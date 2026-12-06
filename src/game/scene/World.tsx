import { Environment, Lightformer, Sky } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { WORLD_HALF, biomeAt, fbm, heightAt, valueNoise, type Biome } from "../sim/world";
import { NIGHT_MIN_LIGHT, daylight, dusk, sunDirection, timeOfDay } from "../sim/daynight";
import { TREE_SHADOW_LAYER } from "./shadowBudget";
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

/** Live weather shared by the scene (rain 0..1 where the player is, flood metres). */
export const weatherNow = { rain: 0, flood: 0 };

export function Water() {
  const ref = useRef<THREE.Mesh>(null);
  const a = useMemo(() => tiled(waterNormals(), 8000 / WATER_TILE_M), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#2a7f9e", transparent: true, opacity: 0.8, roughness: 0.18, metalness: 0.15, normalMap: a });
    m.normalScale.set(0.55, 0.55);
    return m;
  }, [a]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    a.offset.x += WATER_FLOW * dt; a.offset.y += WATER_FLOW * 0.6 * dt;
    if (ref.current) ref.current.position.y = weatherNow.flood;
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={0} material={mat}>
      <planeGeometry args={[8000, 8000, 1, 1]} />
    </mesh>
  );
}

const DAY_BG = new THREE.Color("#cfe0e6"), NIGHT_BG = new THREE.Color("#0d1626"), DUSK_BG = new THREE.Color("#e8a274");
const DAY_FOG = new THREE.Color("#cdd9d4"), NIGHT_FOG = new THREE.Color("#121c2c"), DUSK_FOG = new THREE.Color("#d9a07c");
const SUN_COL = new THREE.Color("#ffe7c2"), DUSK_SUN = new THREE.Color("#ff9a5a"), MOON_COL = new THREE.Color("#9fb8ff");
const SKY_DAY = new THREE.Color("#fff4dc"), SKY_NIGHT = new THREE.Color("#5a6f9e");
const sunDir = new THREE.Vector3();
const RAIN_BG = new THREE.Color("#7d868c");

export function Atmosphere() {
  const scene = useThree((s) => s.scene);
  const sky = useRef<THREE.Mesh>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const bg = useMemo(() => new THREE.Color("#cfe0e6"), []);
  const fogRef = useRef<THREE.Fog>(null);
  useFrame(() => {
    const t = timeOfDay(Date.now());
    const d = daylight(t), k = dusk(t);
    const [x, y, z] = sunDirection(t);
    sunDir.set(x, y, z);
    const wet = weatherNow.rain;
    bg.copy(NIGHT_BG).lerp(DAY_BG, d).lerp(DUSK_BG, k * 0.45).lerp(RAIN_BG, wet * 0.6 * d);
    scene.background = bg;
    if (fogRef.current) { fogRef.current.color.copy(NIGHT_FOG).lerp(DAY_FOG, d).lerp(DUSK_FOG, k * 0.4).lerp(RAIN_BG, wet * 0.6 * d); fogRef.current.far = 560 - 340 * wet; fogRef.current.near = 160 - 130 * wet; }
    const m = sky.current?.material as THREE.ShaderMaterial | undefined;
    if (m?.uniforms["sunPosition"]) (m.uniforms["sunPosition"].value as THREE.Vector3).set(x * 4000, y * 4000, z * 4000);
    if (sky.current) sky.current.visible = y > -0.15 && wet < 0.5;
    if (hemi.current) {
      hemi.current.intensity = (NIGHT_MIN_LIGHT + (0.9 - NIGHT_MIN_LIGHT) * d) * (1 - 0.3 * wet);
      hemi.current.color.copy(SKY_NIGHT).lerp(SKY_DAY, d);
    }
    scene.environmentIntensity = 0.35 + 0.65 * d;
  });
  return (
    <>
      <fog ref={fogRef} attach="fog" args={["#cdd9d4", 160, 560]} />
      <Sky ref={sky as never} distance={4500} sunPosition={[300, 160, -200]} turbidity={6} rayleigh={1.2} mieCoefficient={0.006} />
      <hemisphereLight ref={hemi} args={["#fff4dc", "#6b5a3a", 0.9]} />
      <Sun />
      <Environment resolution={64}>
        <Lightformer intensity={1.6} position={[0, 5, 0]} scale={[10, 10, 1]} rotation-x={Math.PI / 2} />
        <Lightformer intensity={0.8} color="#ffd9a8" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
        <Lightformer intensity={0.6} color="#9fc8d8" position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
      </Environment>
    </>
  );
}

const SHADOW_SPAN = 70; // metres of ground around the camera that get shadows

/** Sun with a small shadow box that follows the camera, sized down on phones. */
function Sun() {
  const ref = useRef<THREE.DirectionalLight>(null);
  const camera = useThree((s) => s.camera);
  const mobile = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);
  useEffect(() => {
    const l = ref.current; if (!l) return;
    const c = l.shadow.camera;
    c.layers.enable(TREE_SHADOW_LAYER); // visible models (0) plus phone-only tree shadow geometry (1)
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
    // sun by day, moon (opposite side) by night
    const t = timeOfDay(Date.now());
    const d = daylight(t);
    const up = sunDir.y >= 0 ? 1 : -1;
    const lx = sunDir.x * up, ly = Math.max(0.25, sunDir.y * up), lz = sunDir.z * up;
    l.position.set(sx + lx * 300, cy + ly * 300, sz + lz * 300);
    l.intensity = up > 0 ? 0.25 + 1.75 * d : 0.35;
    if (up > 0) l.color.copy(DUSK_SUN).lerp(SUN_COL, Math.min(1, sunDir.y * 3)); else l.color.copy(MOON_COL);
    l.target.updateMatrixWorld();
  });
  return <directionalLight ref={ref} castShadow intensity={2} color="#ffe7c2" />;
}

const RAIN_DROPS = 1600, RAIN_BOX = 40, RAIN_TOP = 30, DROP_LEN = 0.9, DROP_SPEED = 22;

/** Rain streaks in a box that follows the camera; density follows weatherNow.rain. */
export function Rain() {
  const camera = useThree((s) => s.camera);
  const { geom, seeds } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RAIN_DROPS * 6), 3));
    const sd = new Float32Array(RAIN_DROPS * 3);
    for (let i = 0; i < sd.length; i++) sd[i] = Math.random();
    return { geom: g, seeds: sd };
  }, []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: "#c9d6df", transparent: true, opacity: 0.5, depthWrite: false }), []);
  const ref = useRef<THREE.LineSegments>(null);
  useFrame(() => {
    const rain = weatherNow.rain;
    if (!ref.current) return;
    ref.current.visible = rain > 0.03;
    if (!ref.current.visible) return;
    const n = Math.floor(RAIN_DROPS * Math.min(1, rain));
    const pos = geom.attributes["position"] as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const t = performance.now() / 1000;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (let i = 0; i < n; i++) {
      const sx = seeds[i * 3]!, sz = seeds[i * 3 + 1]!, sp = seeds[i * 3 + 2]!;
      const x = cx + ((((sx * RAIN_BOX - cx) % RAIN_BOX) + RAIN_BOX) % RAIN_BOX) - RAIN_BOX / 2;
      const z = cz + ((((sz * RAIN_BOX - cz) % RAIN_BOX) + RAIN_BOX) % RAIN_BOX) - RAIN_BOX / 2;
      const y = cy - 12 + (((RAIN_TOP - ((t * DROP_SPEED * (0.8 + sp * 0.4) + sp * RAIN_TOP) % RAIN_TOP)) + RAIN_TOP) % RAIN_TOP);
      const o = i * 6;
      arr[o] = x; arr[o + 1] = y; arr[o + 2] = z;
      arr[o + 3] = x + 0.08; arr[o + 4] = y - DROP_LEN; arr[o + 5] = z;
    }
    geom.setDrawRange(0, n * 2);
    pos.needsUpdate = true;
    mat.opacity = 0.3 + 0.3 * rain;
  });
  return <lineSegments ref={ref} geometry={geom} material={mat} frustumCulled={false} />;
}
