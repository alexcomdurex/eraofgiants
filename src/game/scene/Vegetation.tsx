import { useThree, useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { rt } from "../runtime";
import { biomeAt, heightAt, rng, type Prop, type PropKind } from "../sim/world";
import { MOBILE_TREE_SHADOW_LIMIT, TREE_SHADOW_LAYER, nearbyShadowProps } from "./shadowBudget";
import { barkTexture, foliageTexture, rockTexture, skinTexture, tiled } from "./textures";

type Tex = "bark" | "leaf" | "rock" | "plain";
const TEX: Record<Exclude<Tex, "plain">, () => THREE.Texture> = { bark: barkTexture, leaf: foliageTexture, rock: rockTexture };

type Part = {
  geom: THREE.BufferGeometry;
  color: string;
  pos: [number, number, number];
  scale: [number, number, number];
  palette?: string[];
  tex?: Tex; // default: bark for trunks (cylinders), leaf for the rest
  rep?: [number, number]; // texture tiling on this part
};

const ico = new THREE.IcosahedronGeometry(1, 0);
const ico1 = new THREE.IcosahedronGeometry(1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 6);
const taper = new THREE.CylinderGeometry(0.5, 1, 1, 7);
const cone = new THREE.ConeGeometry(1, 1, 7);
const dodec = new THREE.DodecahedronGeometry(1, 0);
const box = new THREE.BoxGeometry(1, 1, 1);

const PARTS: Record<PropKind, Part[]> = {
  conifer: [
    { geom: cyl, color: "#5a3b24", pos: [0, 1.5, 0], scale: [0.35, 3, 0.35] },
    { geom: cone, color: "#2f5a2e", pos: [0, 5.5, 0], scale: [2.4, 6, 2.4], palette: ["#2f5a2e", "#3a6634", "#2a4f2a"] },
    { geom: cone, color: "#356233", pos: [0, 8.6, 0], scale: [1.6, 4, 1.6], palette: ["#356233", "#2f5a2e"] },
  ],
  oak: [
    { geom: cyl, color: "#5e4029", pos: [0, 2, 0], scale: [0.45, 4, 0.45] },
    { geom: ico1, color: "#4f7f35", pos: [0, 5.8, 0], scale: [3.4, 2.8, 3.4], palette: ["#4f7f35", "#5f8c3a", "#6b8f2f", "#4a7330"] },
  ],
  sequoia: [
    { geom: taper, color: "#8a3e22", pos: [0, 20, 0], scale: [2.6, 40, 2.6], rep: [3, 12], palette: ["#8a3e22", "#7a3520", "#94482a"] },
    { geom: cone, color: "#2c4a26", pos: [0, 40, 0], scale: [6, 22, 6] },
    { geom: cone, color: "#33552b", pos: [0, 30, 0], scale: [7, 10, 7] },
  ],
  acacia: [
    { geom: cyl, color: "#6b4a2c", pos: [0, 2.6, 0], scale: [0.3, 5.2, 0.3] },
    { geom: cyl, color: "#7a8a3a", pos: [0, 5.6, 0], scale: [5, 0.9, 5], palette: ["#7a8a3a", "#6c7d34", "#8a9040"] },
  ],
  palm: [
    { geom: taper, color: "#8a6a44", pos: [0, 3.6, 0], scale: [0.35, 7.2, 0.35] },
    { geom: ico, color: "#3f7a34", pos: [0, 7.3, 0], scale: [3.4, 0.9, 3.4], palette: ["#3f7a34", "#4f8a3a"] },
  ],
  cactus: [
    { geom: cyl, color: "#4f7a3a", pos: [0, 2, 0], scale: [0.45, 4, 0.45], tex: "leaf", rep: [3, 2] },
    { geom: cyl, color: "#4f7a3a", pos: [0.85, 2.6, 0], scale: [0.28, 1.8, 0.28], tex: "leaf", rep: [3, 2] },
    { geom: cyl, color: "#4f7a3a", pos: [-0.8, 2.1, 0], scale: [0.26, 1.4, 0.26], tex: "leaf", rep: [3, 2] },
  ],
  rock: [{ geom: dodec, color: "#8c857a", pos: [0, 0.5, 0], scale: [1.8, 1.3, 1.6], tex: "rock", rep: [2, 2], palette: ["#8c857a", "#7a7266", "#a0563a", "#b8754a"] }],
  bush: [{ geom: ico, color: "#4d7a34", pos: [0, 0.8, 0], scale: [1.4, 1.1, 1.4], palette: ["#4d7a34", "#5b8a3a", "#6f8f3a", "#3f6a2e"] }],
  fern: [{ geom: cone, color: "#5e9a3e", pos: [0, 0.6, 0], scale: [1.1, 1.3, 1.1], palette: ["#5e9a3e", "#4f8a36"] }],
  coral: [
    { geom: cone, color: "#ffffff", pos: [0, 0.8, 0], scale: [0.7, 1.8, 0.7], tex: "rock", palette: ["#ff6f61", "#ff9f43", "#c56cf0", "#ffd166", "#ef476f", "#06d6a0"] },
    { geom: ico, color: "#ffffff", pos: [0.6, 0.5, 0.3], scale: [0.6, 0.6, 0.6], tex: "rock", palette: ["#ffb4a2", "#f78fb3", "#ffd166", "#e56b6f"] },
  ],
  kelp: [
    { geom: box, color: "#3f6b2a", pos: [0, 3, 0], scale: [0.35, 6, 0.08], palette: ["#3f6b2a", "#5a7a2a", "#4d6b1f"] },
    { geom: box, color: "#4d7a2a", pos: [0.4, 2.2, 0.2], scale: [0.3, 4.4, 0.08], palette: ["#4d7a2a", "#3f6b2a"] },
  ],
};

const m4 = new THREE.Matrix4(), local = new THREE.Matrix4();
const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
const col = new THREE.Color();

// Phones use a bounded shadow-only copy of nearby trees, never the entire instance set.
const PHONE = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const TREES = new Set<PropKind>(["conifer", "oak", "sequoia", "acacia", "palm"]);

function Layer({ part, props, shadow }: { part: Part; props: Prop[]; shadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const material = useMemo(() => {
    const kind: Tex = part.tex ?? (part.geom === cyl || part.geom === taper ? "bark" : "leaf");
    const [rx, ry]: [number, number] = part.rep ?? (kind === "bark" ? [2, 3] : [2, 2]);
    const map = kind === "plain" ? null : tiled(TEX[kind](), rx, ry);
    return new THREE.MeshStandardMaterial({ color: part.palette ? "#ffffff" : part.color, flatShading: true, roughness: 0.9, map });
  }, [part]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    local.compose(v.set(...part.pos), q.identity(), sc.set(...part.scale));
    props.forEach((p, i) => {
      m4.compose(v.set(p.x, p.y - 0.2, p.z), q.setFromEuler(e.set(0, p.r, 0)), sc.setScalar(p.s));
      m4.multiply(local);
      mesh.setMatrixAt(i, m4);
      if (part.palette) mesh.setColorAt(i, col.set(part.palette[Math.floor(p.c * part.palette.length) % part.palette.length] ?? part.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [part, props]);
  return <instancedMesh ref={ref} castShadow={shadow} args={[part.geom, material, props.length]} frustumCulled={false} />;
}

function NearbyTreeShadow({ part, props }: { part: Part; props: Prop[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const camera = useThree((state) => state.camera);
  const last = useRef({ x: NaN, z: NaN });
  useLayoutEffect(() => { if (ref.current) ref.current.layers.set(TREE_SHADOW_LAYER); }, []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const x = Math.round(camera.position.x / 12), z = Math.round(camera.position.z / 12);
    if (x === last.current.x && z === last.current.z) return;
    last.current = { x, z };
    const nearby = nearbyShadowProps(props, camera.position.x, camera.position.z);
    local.compose(v.set(...part.pos), q.identity(), sc.set(...part.scale));
    nearby.forEach((p, i) => {
      m4.compose(v.set(p.x, p.y - 0.2, p.z), q.setFromEuler(e.set(0, p.r, 0)), sc.setScalar(p.s));
      mesh.setMatrixAt(i, m4.multiply(local));
    });
    mesh.count = nearby.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[part.geom, undefined, MOBILE_TREE_SHADOW_LIMIT]} count={0} castShadow frustumCulled={false} />;
}

export function Vegetation() {
  const groups = useMemo(() => {
    const by = new Map<PropKind, Prop[]>();
    for (const p of rt().props) {
      const arr = by.get(p.kind);
      if (arr) arr.push(p);
      else by.set(p.kind, [p]);
    }
    return [...by.entries()];
  }, []);
  return (
    <>
      {groups.map(([kind, props]) =>
        PARTS[kind].map((part, i) => <group key={`${kind}-${i}`}>
          <Layer part={part} props={props} shadow={!PHONE && kind !== "coral" && kind !== "kelp" && kind !== "fern"} />
          {PHONE && TREES.has(kind) && <NearbyTreeShadow part={part} props={props} />}
        </group>),
      )}
    </>
  );
}

// ---------- Fish schools ----------
const fishGeom = (() => {
  const g = new THREE.ConeGeometry(0.25, 1, 5);
  g.rotateX(Math.PI / 2);
  return g;
})();
const FISH_COLORS = ["#ff8c42", "#3fa7d6", "#f4d35e", "#ee6352", "#59cd90", "#c3a1ff"];

type School = { x: number; z: number; y: number; r: number; speed: number; n: number; color: string; size: number };

export function Fish() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const schools = useMemo(() => {
    const rand = rng(42);
    const list: School[] = [];
    let tries = 0;
    while (list.length < 22 && tries < 4000) {
      tries++;
      const x = 340 + rand() * 420;
      const z = (rand() - 0.5) * 1400;
      const h = heightAt(x, z);
      if (h > -3) continue;
      list.push({ x, z, y: Math.max(h + 1.2, -6 + rand() * 4.5), r: 4 + rand() * 8, speed: 0.3 + rand() * 0.5, n: 8, color: FISH_COLORS[list.length % FISH_COLORS.length] ?? "#ff8c42", size: 0.6 + rand() * 1.2 });
    }
    // a few in lakes near the coast mouth too
    return list;
  }, []);
  const count = schools.reduce((a, s) => a + s.n, 0);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", flatShading: true, roughness: 0.5, map: tiled(skinTexture(), 1, 2) }), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let i = 0;
    for (const s of schools) for (let k = 0; k < s.n; k++) mesh.setColorAt(i++, col.set(s.color));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [schools]);

  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;
    const p = rt().player;
    let i = 0;
    for (const s of schools) {
      const far = Math.hypot(s.x - p.x, s.z - p.z) > 220;
      for (let k = 0; k < s.n; k++, i++) {
        if (far && t > 1) continue;
        const a = t * s.speed + (k / s.n) * Math.PI * 2 * 0.35 + k * 0.2;
        const rr = s.r + Math.sin(k * 1.7) * 1.5;
        const x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr;
        const y = s.y + Math.sin(t * 2 + k) * 0.3 + (k % 3) * 0.5;
        m4.compose(v.set(x, y, z), q.setFromEuler(e.set(0, -a, Math.sin(t * 8 + k) * 0.2)), sc.setScalar(s.size));
        mesh.setMatrixAt(i, m4);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[fishGeom, material, count]} frustumCulled={false} />;
}

// ---------- Grass ----------
// Blades on a world-anchored grid around the player, rebuilt when the player
// crosses into a new 8 m cell, so grass doesn't slide along with the camera.
const MOBILE = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const GRASS_RADIUS = MOBILE ? 28 : 42;
const GRASS_STEP = MOBILE ? 1.6 : 1.15;
const GRASS_REBUILD = 8;
const GRASS_DENSITY: Partial<Record<string, { p: number; colors: string[]; h: number }>> = {
  savanna: { p: 0.9, colors: ["#b8a94a", "#a89a3c", "#c4b25a", "#9a9a40"], h: 0.9 },
  temperate: { p: 0.95, colors: ["#4f8a32", "#5e9a3a", "#467a2c", "#6aa040"], h: 0.7 },
  sequoia: { p: 0.7, colors: ["#3f7a2e", "#4a8434", "#386a28"], h: 0.6 },
  coast: { p: 0.35, colors: ["#8aa04a", "#7a9a40"], h: 0.6 },
  badlands: { p: 0.15, colors: ["#a8904a", "#988040"], h: 0.5 },
};
const bladeGeom = (() => {
  const g = new THREE.ConeGeometry(0.07, 1, 3, 1, true);
  g.translate(0, 0.5, 0);
  return g;
})();
const GRASS_MAX = Math.ceil(((GRASS_RADIUS * 2) / GRASS_STEP) ** 2 * 0.8) * 3;

export function Grass() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const last = useRef({ cx: NaN, cz: NaN });
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, side: THREE.DoubleSide }), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const p = rt().player;
    const cx = Math.round(p.x / GRASS_REBUILD), cz = Math.round(p.z / GRASS_REBUILD);
    if (cx === last.current.cx && cz === last.current.cz) return;
    last.current = { cx, cz };
    const ox = cx * GRASS_REBUILD, oz = cz * GRASS_REBUILD;
    let n = 0;
    const g0x = Math.floor((ox - GRASS_RADIUS) / GRASS_STEP), g1x = Math.ceil((ox + GRASS_RADIUS) / GRASS_STEP);
    const g0z = Math.floor((oz - GRASS_RADIUS) / GRASS_STEP), g1z = Math.ceil((oz + GRASS_RADIUS) / GRASS_STEP);
    for (let gx = g0x; gx <= g1x && n < GRASS_MAX - 3; gx++)
      for (let gz = g0z; gz <= g1z && n < GRASS_MAX - 3; gz++) {
        const r = rng(gx * 73856093 ^ gz * 19349663);
        const x = (gx + r()) * GRASS_STEP, z = (gz + r()) * GRASS_STEP;
        const dx = x - ox, dz = z - oz;
        if (dx * dx + dz * dz > GRASS_RADIUS * GRASS_RADIUS) continue;
        const d = GRASS_DENSITY[biomeAt(x, z)];
        if (!d || r() > d.p) continue;
        const y = heightAt(x, z);
        if (y < 0.5) continue;
        // a small tuft of 3 blades
        for (let k = 0; k < 3; k++) {
          const bx = x + (r() - 0.5) * 0.5, bz = z + (r() - 0.5) * 0.5;
          const hh = d.h * (0.6 + r() * 0.8);
          m4.compose(v.set(bx, y - 0.05, bz), q.setFromEuler(e.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.5)), sc.set(1, hh, 1));
          mesh.setMatrixAt(n, m4);
          mesh.setColorAt(n, col.set(d.colors[Math.floor(r() * d.colors.length)] ?? "#5e9a3a"));
          n++;
        }
      }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[bladeGeom, material, GRASS_MAX]} receiveShadow frustumCulled={false} />;
}
