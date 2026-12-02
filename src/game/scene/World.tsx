import { Environment, Lightformer, Sky } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { WORLD_HALF, biomeAt, fbm, heightAt, valueNoise, type Biome } from "../sim/world";
import { groundTexture, tiled, waterNormals } from "./textures";

const GROUND_TILE_M = 4.5; // metres per repeat of the ground grain
const WATER_TILE_M = 22;
const WATER_FLOW = 0.012; // ripple drift, tiles per second

const BIOME_COLORS: Record<Biome, [string, string]> = {
  desert: ["#e3c27f", "#d4a862"],
  coast: ["#e9d8a6", "#cdb98a"],
  temperate: ["#5a8a3c", "#2f5a2a"],
  sequoia: ["#3d5a2c", "#4a3a26"],
  badlands: ["#b8643a", "#d08752"],
  savanna: ["#c9b35e", "#8a9a46"],
  ocean: ["#c9b98a", "#a89a72"],
  snow: ["#f4f7fa", "#dfe8ef"],
};

export function Terrain() {
  const geom = useMemo(() => {
    const SEG = 300;
    const size = WORLD_HALF * 2 + 400;
    const g = new THREE.PlaneGeometry(size, size, SEG, SEG);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const a = new THREE.Color(), b = new THREE.Color(), sand = new THREE.Color("#d9c48e"), deep = new THREE.Color("#8d8466");
    const rockA = new THREE.Color("#9a4e2c"), rockB = new THREE.Color("#e2a06a");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const biome = biomeAt(x, z);
      const [c1, c2] = BIOME_COLORS[biome];
      a.set(c1); b.set(c2);
      a.lerp(b, Math.min(1, Math.max(0, (fbm(x * 0.02, z * 0.02, 3) - 0.3) * 2.2)));
      a.offsetHSL(0, 0, (valueNoise(x * 0.35, z * 0.35) - 0.5) * 0.06);
      if (biome === "badlands" && h > 14) a.copy(rockA).lerp(rockB, (Math.floor(h / 4) % 2) * 0.6 + fbm(x * 0.1, z * 0.1, 1) * 0.3);
      if (h < 1.2 && h > -1.5) a.lerp(sand, 0.85);
      else if (h <= -1.5) a.copy(sand).lerp(deep, Math.min(1, -h / 25));
      colors.set([a.r, a.g, a.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const map = useMemo(() => tiled(groundTexture(), (WORLD_HALF * 2 + 400) / GROUND_TILE_M), []);
  return (
    <mesh geometry={geom} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.95} map={map} />
    </mesh>
  );
}

export function Water() {
  const a = useMemo(() => tiled(waterNormals(), 8000 / WATER_TILE_M), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#2a7f9e", transparent: true, opacity: 0.8, roughness: 0.18, metalness: 0.15, normalMap: a });
    m.normalScale.set(0.55, 0.55);
    return m;
  }, [a]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    a.offset.x += WATER_FLOW * dt; a.offset.y += WATER_FLOW * 0.6 * dt;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0} material={mat}>
      <planeGeometry args={[8000, 8000, 1, 1]} />
    </mesh>
  );
}

export function Atmosphere() {
  return (
    <>
      <color attach="background" args={["#cfe0e6"]} />
      <fog attach="fog" args={["#cdd9d4", 160, 560]} />
      <Sky distance={4500} sunPosition={[300, 160, -200]} turbidity={6} rayleigh={1.2} mieCoefficient={0.006} />
      <hemisphereLight args={["#fff4dc", "#6b5a3a", 0.9]} />
      <Sun />
      <Environment resolution={64}>
        <Lightformer intensity={1.6} position={[0, 5, 0]} scale={[10, 10, 1]} rotation-x={Math.PI / 2} />
        <Lightformer intensity={0.8} color="#ffd9a8" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
        <Lightformer intensity={0.6} color="#9fc8d8" position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>
    </>
  );
}

const SUN_DIR = new THREE.Vector3(300, 260, -200).normalize();
const SHADOW_SPAN = 70; // metres of ground around the camera that get shadows

/** Sun with a small shadow box that follows the camera, sized down on phones. */
function Sun() {
  const ref = useRef<THREE.DirectionalLight>(null);
  const camera = useThree((s) => s.camera);
  const mobile = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);
  useEffect(() => {
    const l = ref.current; if (!l) return;
    const c = l.shadow.camera;
    c.left = c.bottom = -SHADOW_SPAN / 2; c.right = c.top = SHADOW_SPAN / 2;
    c.near = 1; c.far = 600;
    l.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    l.shadow.bias = -0.0005; l.shadow.normalBias = 0.04;
    c.updateProjectionMatrix();
  }, [mobile]);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const l = ref.current; if (!l) return;
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const cx = camera.position.x + fwd.x * 18, cz = camera.position.z + fwd.z * 18;
    const cy = heightAt(cx, cz);
    // snap to shadow texels so edges don't shimmer while moving
    const step = SHADOW_SPAN / l.shadow.mapSize.x;
    const sx = Math.round(cx / step) * step, sz = Math.round(cz / step) * step;
    l.target.position.set(sx, cy, sz);
    l.position.set(sx + SUN_DIR.x * 300, cy + SUN_DIR.y * 300, sz + SUN_DIR.z * 300);
    l.target.updateMatrixWorld();
  });
  return <directionalLight ref={ref} castShadow intensity={2} color="#ffe7c2" />;
}
