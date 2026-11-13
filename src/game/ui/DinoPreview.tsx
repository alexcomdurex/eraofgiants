import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type * as THREE from "three";
import type { DinoSpec } from "../data/dinos";
import { DinoModel, newMotion } from "../scene/DinoModel";

function Turntable({ spec }: { spec: DinoSpec }) {
  const ref = useRef<THREE.Group>(null);
  const motion = useMemo(() => newMotion(4), []);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += Math.min(dt, 0.05) * 0.5; });
  return (
    <group ref={ref} position={[0, -0.9, 0]}>
      <DinoModel key={spec.id} spec={spec} motion={motion} />
    </group>
  );
}

export function DinoPreview({ spec }: { spec: DinoSpec }) {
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
      <Turntable spec={spec} />
    </Canvas>
  );
}
