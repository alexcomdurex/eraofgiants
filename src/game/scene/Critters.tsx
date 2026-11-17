// Draws the small wild animals (giant dragonflies, early birds, lizards) as instanced low-poly meshes.
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rt } from "../runtime";
import type { CritterKind } from "../sim/critters";
import { skinTexture, tiled } from "./textures";

type V3 = [number, number, number];
const box = new THREE.BoxGeometry(1, 1, 1);
const ico = new THREE.IcosahedronGeometry(1, 0);
const cone = new THREE.ConeGeometry(1, 1, 5);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 5);

function part(g: THREE.BufferGeometry, pos: V3, scale: V3, rot: V3 = [0, 0, 0]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
  const out = g.index ? g.toNonIndexed() : g.clone();
  return out.applyMatrix4(m);
}

function flat(quads: V3[][]) {
  const pos: number[] = [];
  for (const [a, b, c, d] of quads) pos.push(...a!, ...b!, ...c!, ...a!, ...c!, ...d!);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const LIZARD = mergeGeometries([
  part(box, [0, 0.07, 0.02], [0.17, 0.09, 0.42]),
  part(box, [0, 0.08, 0.3], [0.12, 0.07, 0.16]),
  part(cone, [0, 0.07, -0.38], [0.07, 0.42, 0.05], [-Math.PI / 2, 0, 0]),
  part(box, [0.13, 0.025, 0.14], [0.1, 0.04, 0.05]),
  part(box, [-0.13, 0.025, 0.14], [0.1, 0.04, 0.05]),
  part(box, [0.13, 0.025, -0.1], [0.1, 0.04, 0.05]),
  part(box, [-0.13, 0.025, -0.1], [0.1, 0.04, 0.05]),
])!;

const BIRD = mergeGeometries([
  part(ico, [0, 0.32, 0], [0.13, 0.13, 0.2]),
  part(ico, [0, 0.45, 0.17], [0.08, 0.08, 0.09]),
  part(cone, [0, 0.44, 0.28], [0.03, 0.09, 0.03], [Math.PI / 2, 0, 0]),
  part(box, [0, 0.33, -0.27], [0.14, 0.02, 0.22], [0.2, 0, 0]),
  part(box, [0.05, 0.11, 0], [0.02, 0.22, 0.02]),
  part(box, [-0.05, 0.11, 0], [0.02, 0.22, 0.02]),
])!;
const BIRD_WING = flat([[[0, 0, 0.09], [0, 0, -0.09], [0.48, 0, -0.14], [0.42, 0, 0.03]]]);

const INSECT = mergeGeometries([
  part(cyl, [0, 0, -0.08], [0.035, 0.5, 0.035], [Math.PI / 2, 0, 0]),
  part(ico, [0, 0, 0.18], [0.06, 0.05, 0.08]),
  part(ico, [0, 0, 0.3], [0.06, 0.05, 0.05]),
])!;
const INSECT_WING = flat([
  [[0, 0, 0.22], [0, 0, 0.17], [0.55, 0, 0.17], [0.52, 0, 0.22]],
  [[0, 0, 0.15], [0, 0, 0.1], [0.48, 0, 0.09], [0.5, 0, 0.14]],
]);

type Cfg = { body: THREE.BufferGeometry; wing: THREE.BufferGeometry | null; shoulder: V3; scale: number; colors: string[]; wingColors: string[] };
const KINDS: Record<CritterKind, Cfg> = {
  lizard: { body: LIZARD, wing: null, shoulder: [0, 0, 0], scale: 1.25, colors: ["#c9a26b", "#5f8a3a", "#4b6e8a"], wingColors: [] },
  bird: { body: BIRD, wing: BIRD_WING, shoulder: [0.08, 0.36, 0.03], scale: 1.3, colors: ["#7a4a2a", "#3a5f8a", "#3a3a34"], wingColors: ["#5e3a22", "#2c4a6e", "#2a2a26"] },
  insect: { body: INSECT, wing: INSECT_WING, shoulder: [0.03, 0.03, 0], scale: 1.3, colors: ["#2a7f9e", "#6a8f2a", "#9e4a2a"], wingColors: ["#cfe8f0", "#e8f0cf", "#f0dccf"] },
};
const ORDER: CritterKind[] = ["lizard", "bird", "insect"];

const base = new THREE.Matrix4(), local = new THREE.Matrix4(), m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
const col = new THREE.Color();

function Layer({ kind, n }: { kind: CritterKind; n: number }) {
  const cfg = KINDS[kind];
  const body = useRef<THREE.InstancedMesh>(null);
  const wings = useRef<THREE.InstancedMesh>(null);
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", flatShading: true, roughness: 0.8, map: tiled(skinTexture(), 1, 1) }), []);
  const wingMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#ffffff", side: THREE.DoubleSide, flatShading: true, roughness: 0.6, transparent: kind === "insect", opacity: kind === "insect" ? 0.6 : 1 }),
    [kind],
  );

  useLayoutEffect(() => {
    for (let i = 0; i < n; i++) {
      body.current?.setMatrixAt(i, zero);
      body.current?.setColorAt(i, col.set(cfg.colors[0]!));
      for (const j of [2 * i, 2 * i + 1]) {
        wings.current?.setMatrixAt(j, zero);
        wings.current?.setColorAt(j, col.set(cfg.wingColors[0] ?? "#ffffff"));
      }
    }
  }, [cfg, n]);

  useFrame((state) => {
    const b = body.current, w = wings.current;
    if (!b) return;
    const r = rt(), p = r.player, t = state.clock.elapsedTime;
    r.critters.forEach((c, i) => {
      const show = c.kind === kind && c.state !== "gone" && Math.hypot(c.x - p.x, c.z - p.z) < 170;
      if (!show) {
        b.setMatrixAt(i, zero);
        if (w) { w.setMatrixAt(2 * i, zero); w.setMatrixAt(2 * i + 1, zero); }
        return;
      }
      let yaw = c.heading, bob = 0, pitch = 0, wingAngle = 0, span = 1;
      if (kind === "lizard") {
        yaw += Math.sin(c.phase * 16) * 0.18 * Math.min(1, c.speed / 3);
      } else if (kind === "bird") {
        if (c.alt < 0.3) {
          bob = c.speed > 0.3 ? Math.abs(Math.sin(c.phase * 12)) * 0.06 : 0;
          pitch = c.speed < 0.3 && Math.sin(c.phase * 1.7) > 0.9 ? 0.45 : 0; // pecking
          wingAngle = -0.35; span = 0.4; // folded against the body
        } else {
          pitch = -0.1;
          wingAngle = Math.sin(t * 16 + c.phase) * 0.8 + 0.1;
        }
      } else {
        bob = Math.sin(t * 3 + c.phase) * 0.08;
        wingAngle = Math.sin(t * 45 + c.phase) * 0.35;
      }
      base.compose(v.set(c.x, c.y + bob, c.z), q.setFromEuler(e.set(pitch, yaw, 0, "YXZ")), sc.setScalar(cfg.scale));
      b.setMatrixAt(i, base);
      b.setColorAt(i, col.set(cfg.colors[c.variant] ?? cfg.colors[0]!));
      if (w) {
        const [sx, sy, sz] = cfg.shoulder;
        for (const side of [1, -1]) {
          local.compose(v.set(side * sx, sy, sz), q.setFromEuler(e.set(0, 0, side * wingAngle, "XYZ")), sc.set(side * span, 1, 1));
          m4.multiplyMatrices(base, local);
          const j = 2 * i + (side > 0 ? 0 : 1);
          w.setMatrixAt(j, m4);
          w.setColorAt(j, col.set(cfg.wingColors[c.variant] ?? "#ffffff"));
        }
      }
    });
    b.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (w) {
      w.instanceMatrix.needsUpdate = true;
      if (w.instanceColor) w.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={body} args={[cfg.body, bodyMat, n]} frustumCulled={false} />
      {cfg.wing && <instancedMesh ref={wings} args={[cfg.wing, wingMat, n * 2]} frustumCulled={false} />}
    </>
  );
}

export function Critters() {
  const n = rt().critters.length;
  return (
    <>
      {ORDER.map((k) => (
        <Layer key={k} kind={k} n={n} />
      ))}
    </>
  );
}
