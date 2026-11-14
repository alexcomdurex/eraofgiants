import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import type { DinoSpec } from "../data/dinos";
import { DinoModel, newMotion } from "../scene/DinoModel";

/** `roar` changes id each time a call starts; the model plays its roar pose for `dur` seconds. */
export type PreviewRoar = { id: number; dur: number } | null;

function Turntable({ spec, roar }: { spec: DinoSpec; roar: PreviewRoar }) {
  const ref = useRef<THREE.Group>(null);
  const motion = useMemo(() => newMotion(4), []);
  const roarDur = useRef(1);
  useEffect(() => {
    if (!roar) return;
    roarDur.current = Math.max(0.3, roar.dur);
    motion.roar = 1;
  }, [roar, motion]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    if (ref.current) ref.current.rotation.y += dt * 0.5;
    if (motion.roar > 0) motion.roar = Math.max(0, motion.roar - dt / roarDur.current);
  });
  return (
    <group ref={ref} position={[0, -0.9, 0]}>
      <DinoModel key={spec.id} spec={spec} motion={motion} />
    </group>
  );
}

export function DinoPreview({ spec, roar = null }: { spec: DinoSpec; roar?: PreviewRoar }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ fov: 35, position: [5.2, 1.8, 3] }} onCreated={({ camera }) => camera.lookAt(0, 0, 0)}>
      <hemisphereLight args={["#fff1d6", "#6a5a46", 2]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 2]} intensity={2} color="#ffe2b8" />
      <directionalLight position={[-4, 2, -3]} intensity={0.6} color="#9cc4d6" />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.9}>
        <circleGeometry args={[2.6, 32]} />
        <meshStandardMaterial color="#3a2e22" roughness={1} />
      </mesh>
      <Turntable spec={spec} roar={roar} />
    </Canvas>
  );
}
