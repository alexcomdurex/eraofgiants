// Procedural low-poly dinosaur rigs. Geometry is built once per species in
// unit length (nose-to-tail ≈ 1) and shared by every instance.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DinoSpec, Plan } from "../data/dinos";
import { skinTexture } from "./textures";
import { anatomyFor } from "./anatomy";

type V3 = [number, number, number];

const G = {
  sphere: new THREE.IcosahedronGeometry(1, 2),
  hemi: new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  taper: new THREE.CylinderGeometry(0.55, 1, 1, 10),
  tail: new THREE.CylinderGeometry(0.62, 1, 1, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
};

const BONE = "#e6d9bb";
const DARK = "#17110c";
const UP = new THREE.Vector3(0, 1, 0);

class Parts {
  geoms: THREE.BufferGeometry[] = [];
  add(base: THREE.BufferGeometry, color: string, pos: V3, scale: V3, rot: V3 = [0, 0, 0]) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    );
    this.push(base, color, m);
  }
  seg(base: THREE.BufferGeometry, color: string, a: V3, b: V3, r: number) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
    const m = new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r));
    this.push(base, color, m);
  }
  /** A flat membrane triangle, built in both windings because the material is front-side only. */
  tri(color: string, a: V3, b: V3, c: V3) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
    this.push(g, color, new THREE.Matrix4());
  }
  private push(base: THREE.BufferGeometry, color: string, m: THREE.Matrix4) {
    const g = base.index ? base.toNonIndexed() : base.clone();
    g.applyMatrix4(m);
    boxUV(g);
    const c = new THREE.Color(color);
    const n = g.getAttribute("position").count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    this.geoms.push(g);
  }
  merge() {
    const g = mergeGeometries(this.geoms);
    if (!g) throw new Error("Unable to merge dinosaur geometry");
    g.computeBoundingSphere();
    return g;
  }
}

const SKIN_TILE = 7; // scale tiles per unit body length

/** Box-projected UVs per triangle (from its face normal) so the shared scale texture wraps every part. */
function boxUV(g: THREE.BufferGeometry) {
  const pos = g.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      const [u, w] = ax >= ay && ax >= az ? [v.z, v.y] : ay >= az ? [v.x, v.z] : [v.x, v.y];
      uv[(i + k) * 2] = u * SKIN_TILE;
      uv[(i + k) * 2 + 1] = w * SKIN_TILE;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (g.getAttribute("normal")) g.deleteAttribute("normal");
}

type Shape = {
  quad: boolean; sprawl?: boolean;
  hip: number; frontHip: number; tilt: number;
  torso: { w: number; h: number; half: number };
  neck: { len: number; pitch: number; r: number };
  head: { len: number; w: number; h: number };
  snout: "normal" | "long" | "duck" | "short";
  tail: { lens: V3; r: number; droop: number };
  legR: number;
  arm: number; armR: number;
};

const SHAPES: Record<Plan, Shape> = {
  theropod: { quad: false, hip: 0.27, frontHip: 0, tilt: 0.04, torso: { w: 0.075, h: 0.09, half: 0.15 }, neck: { len: 0.1, pitch: 0.75, r: 0.045 }, head: { len: 0.13, w: 0.045, h: 0.055 }, snout: "normal", tail: { lens: [0.17, 0.16, 0.15], r: 0.065, droop: 0.1 }, legR: 0.035, arm: 0.055, armR: 0.012 },
  raptor: { quad: false, hip: 0.2, frontHip: 0, tilt: 0.1, torso: { w: 0.045, h: 0.055, half: 0.12 }, neck: { len: 0.1, pitch: 0.95, r: 0.025 }, head: { len: 0.09, w: 0.026, h: 0.03 }, snout: "normal", tail: { lens: [0.17, 0.17, 0.16], r: 0.035, droop: -0.04 }, legR: 0.022, arm: 0.085, armR: 0.012 },
  spinosaurid: { quad: false, hip: 0.22, frontHip: 0, tilt: 0.12, torso: { w: 0.06, h: 0.075, half: 0.16 }, neck: { len: 0.12, pitch: 0.6, r: 0.038 }, head: { len: 0.15, w: 0.03, h: 0.035 }, snout: "long", tail: { lens: [0.16, 0.16, 0.15], r: 0.055, droop: 0.12 }, legR: 0.03, arm: 0.085, armR: 0.018 },
  ornithomimid: { quad: false, hip: 0.3, frontHip: 0, tilt: 0.15, torso: { w: 0.05, h: 0.06, half: 0.11 }, neck: { len: 0.2, pitch: 1.0, r: 0.022 }, head: { len: 0.065, w: 0.02, h: 0.022 }, snout: "short", tail: { lens: [0.14, 0.13, 0.12], r: 0.04, droop: 0.05 }, legR: 0.022, arm: 0.1, armR: 0.012 },
  hadrosaur: { quad: true, hip: 0.24, frontHip: 0.17, tilt: 0, torso: { w: 0.075, h: 0.09, half: 0.17 }, neck: { len: 0.11, pitch: 0.6, r: 0.04 }, head: { len: 0.1, w: 0.035, h: 0.04 }, snout: "duck", tail: { lens: [0.15, 0.14, 0.13], r: 0.06, droop: 0.08 }, legR: 0.032, arm: 0, armR: 0 },
  stegosaur: { quad: true, hip: 0.22, frontHip: 0.13, tilt: 0, torso: { w: 0.08, h: 0.1, half: 0.2 }, neck: { len: 0.09, pitch: -0.25, r: 0.03 }, head: { len: 0.06, w: 0.025, h: 0.026 }, snout: "short", tail: { lens: [0.14, 0.13, 0.12], r: 0.06, droop: -0.05 }, legR: 0.035, arm: 0, armR: 0 },
  ceratopsian: { quad: true, hip: 0.2, frontHip: 0.17, tilt: 0, torso: { w: 0.1, h: 0.1, half: 0.2 }, neck: { len: 0.05, pitch: -0.1, r: 0.06 }, head: { len: 0.15, w: 0.06, h: 0.065 }, snout: "short", tail: { lens: [0.11, 0.1, 0.08], r: 0.06, droop: 0.1 }, legR: 0.045, arm: 0, armR: 0 },
  ankylosaur: { quad: true, hip: 0.13, frontHip: 0.12, tilt: 0, torso: { w: 0.13, h: 0.08, half: 0.22 }, neck: { len: 0.04, pitch: -0.1, r: 0.05 }, head: { len: 0.08, w: 0.05, h: 0.04 }, snout: "short", tail: { lens: [0.13, 0.13, 0.12], r: 0.04, droop: -0.02 }, legR: 0.04, arm: 0, armR: 0 },
  psittacosaur: { quad: false, hip: 0.2, frontHip: 0, tilt: 0.2, torso: { w: 0.065, h: 0.075, half: 0.13 }, neck: { len: 0.07, pitch: 0.7, r: 0.035 }, head: { len: 0.07, w: 0.04, h: 0.045 }, snout: "short", tail: { lens: [0.15, 0.14, 0.13], r: 0.045, droop: 0.1 }, legR: 0.03, arm: 0.08, armR: 0.015 },
  sauropod: { quad: true, hip: 0.17, frontHip: 0.17, tilt: 0, torso: { w: 0.07, h: 0.08, half: 0.15 }, neck: { len: 0.34, pitch: 0.55, r: 0.03 }, head: { len: 0.045, w: 0.016, h: 0.018 }, snout: "short", tail: { lens: [0.16, 0.15, 0.14], r: 0.05, droop: 0.06 }, legR: 0.03, arm: 0, armR: 0 },
  prosauropod: { quad: false, hip: 0.22, frontHip: 0, tilt: 0.15, torso: { w: 0.05, h: 0.06, half: 0.13 }, neck: { len: 0.16, pitch: 0.8, r: 0.024 }, head: { len: 0.06, w: 0.02, h: 0.022 }, snout: "normal", tail: { lens: [0.17, 0.16, 0.15], r: 0.045, droop: 0.05 }, legR: 0.026, arm: 0.08, armR: 0.013 },
  therizinosaur: { quad: false, hip: 0.3, frontHip: 0, tilt: 0.42, torso: { w: 0.08, h: 0.095, half: 0.13 }, neck: { len: 0.16, pitch: 1.05, r: 0.028 }, head: { len: 0.06, w: 0.022, h: 0.026 }, snout: "short", tail: { lens: [0.12, 0.1, 0.08], r: 0.05, droop: 0.2 }, legR: 0.035, arm: 0.12, armR: 0.016 },
  pterosaur: { quad: false, hip: 0.12, frontHip: 0, tilt: 0.35, torso: { w: 0.05, h: 0.055, half: 0.1 }, neck: { len: 0.14, pitch: 0.7, r: 0.02 }, head: { len: 0.22, w: 0.025, h: 0.03 }, snout: "long", tail: { lens: [0.04, 0.03, 0.02], r: 0.015, droop: 0.1 }, legR: 0.015, arm: 0.12, armR: 0.012 },
  crocodilian: { quad: true, sprawl: true, hip: 0.06, frontHip: 0.06, tilt: 0, torso: { w: 0.07, h: 0.04, half: 0.18 }, neck: { len: 0.04, pitch: 0, r: 0.045 }, head: { len: 0.2, w: 0.04, h: 0.026 }, snout: "long", tail: { lens: [0.15, 0.14, 0.13], r: 0.05, droop: 0.02 }, legR: 0.018, arm: 0, armR: 0 },
};

export type LegRig = { pivot: V3; geom: THREE.BufferGeometry; front: boolean; side: number };
export type WingRig = { pivot: V3; geom: THREE.BufferGeometry; side: number };
export type DinoRig = {
  body: THREE.BufferGeometry;
  headPivot: V3; head: THREE.BufferGeometry;
  jawPivot: V3; jaw: THREE.BufferGeometry;
  tailPivot: V3; tailDroop: number; tail: { geom: THREE.BufferGeometry; len: number }[];
  legs: LegRig[];
  wings: WingRig[]; // pterosaurs only: pivot at the shoulder, spread along ±x
  hip: number; // unit hip height
  quad: boolean;
  stiffTail: boolean;
  teeth: { upper: THREE.BufferGeometry; lower: THREE.BufferGeometry; covered: boolean } | null;
};

const cache = new Map<string, DinoRig>();

export function getRig(spec: DinoSpec): DinoRig {
  const hit = cache.get(spec.id);
  if (hit) return hit;
  const rig = build(spec);
  cache.set(spec.id, rig);
  return rig;
}

function build(spec: DinoSpec): DinoRig {
  const f = spec.features;
  const anatomy = anatomyFor(spec);
  let S = SHAPES[spec.plan];
  if (f.tallNeck) S = { ...S, frontHip: S.frontHip * 1.45, neck: { ...S.neck, pitch: 1.15, len: S.neck.len * 1.05 } };
  // Species-specific skeleton proportions; never change gameplay size or speed here.
  if (spec.id === "carnotaurus") S = { ...S, arm: 0.018, armR: 0.007, head: { len: 0.105, w: 0.042, h: 0.067 } };
  if (spec.id === "utahraptor") S = { ...S, torso: { w: 0.057, h: 0.068, half: 0.13 }, head: { len: 0.11, w: 0.032, h: 0.038 }, legR: 0.029 };
  if (anatomy.spinosaur) S = { ...S, hip: 0.15, legR: 0.025, tilt: 0.02, tail: { ...S.tail, droop: 0, r: 0.047 } };
  if (spec.id === "deinocheirus") S = { ...S, hip: 0.23, torso: { w: 0.085, h: 0.095, half: 0.16 }, neck: { len: 0.14, pitch: 0.8, r: 0.034 }, head: { len: 0.13, w: 0.038, h: 0.035 }, snout: "duck" };
  if (spec.id === "quetzalcoatlus") S = { ...S, hip: 0.22, neck: { len: 0.28, pitch: 1.08, r: 0.018 }, head: { len: 0.25, w: 0.022, h: 0.026 }, tail: { ...S.tail, lens: [0.012, 0.009, 0.006] } };
  if (spec.id === "pteranodon") S = { ...S, tail: { ...S.tail, lens: [0.012, 0.009, 0.006] } };
  if (spec.id === "deinosuchus") S = { ...S, head: { len: 0.17, w: 0.058, h: 0.032 } };
  const { body: BODY, belly: BELLY, accent: ACC } = spec.colors;
  let { w: tw, h: th, half } = S.torso;
  if (spec.id === "deinocheirus") { tw *= 1.15; th *= 1.15; }

  const torsoZ = 0.02;
  const tilt = S.quad ? Math.atan2(S.frontHip - S.hip, half * 1.3) : S.tilt;
  const torsoY = S.quad ? (S.hip + S.frontHip) / 2 + th * 0.35 : S.hip + th * 0.35;

  // ---------- body ----------
  const body = new Parts();
  body.add(G.sphere, BODY, [0, torsoY, torsoZ], [tw, th, half], [-tilt, 0, 0]);
  body.add(G.sphere, BELLY, [0, torsoY - th * 0.28, torsoZ], [tw * 0.86, th * 0.78, half * 0.9], [-tilt, 0, 0]);
  const backY = (z: number) => torsoY + th * 0.85 + Math.sin(tilt) * (z - torsoZ);

  const neckBase: V3 = [0, torsoY + th * 0.35 + Math.sin(tilt) * half * 0.8, torsoZ + half * 0.8];
  const neckEnd: V3 = [0, neckBase[1] + Math.sin(S.neck.pitch) * S.neck.len, neckBase[2] + Math.cos(S.neck.pitch) * S.neck.len];
  // S-curve: the mid point bows up and back like a real vertebral column
  const neckMid: V3 = [0, (neckBase[1] + neckEnd[1]) / 2 + S.neck.len * 0.12, (neckBase[2] + neckEnd[2]) / 2 - S.neck.len * 0.08];
  body.seg(G.taper, BODY, neckMid, neckBase, S.neck.r * 1.35);
  body.seg(G.taper, BODY, neckEnd, neckMid, S.neck.r * 1.05);
  body.add(G.sphere, BODY, neckMid, [S.neck.r * 1.08, S.neck.r * 1.08, S.neck.r * 1.08]);
  body.seg(G.taper, BELLY, [0, neckMid[1] - S.neck.r * 0.5, neckMid[2] + S.neck.r * 0.2], [0, neckBase[1] - S.neck.r * 0.6, neckBase[2]], S.neck.r * 0.9);
  // chest and hip muscle masses so the torso isn't a plain egg
  body.add(G.sphere, BODY, [0, torsoY - th * 0.05 + Math.sin(tilt) * half * 0.45, torsoZ + half * 0.5], [tw * 0.95, th * 0.92, half * 0.55], [-tilt, 0, 0]);
  body.add(G.sphere, BODY, [0, torsoY + th * 0.1 - Math.sin(tilt) * half * 0.55, torsoZ - half * 0.6], [tw * 0.9, th * 0.85, half * 0.5], [-tilt, 0, 0]);
  body.add(G.sphere, BODY, neckBase, [S.neck.r * 1.3, S.neck.r * 1.3, S.neck.r * 1.5]);

  // arms (bipeds)
  const ptero = spec.plan === "pterosaur";
  if (!S.quad && S.arm > 0 && !ptero) {
    const arm = f.longArms ? S.arm * 1.35 : S.arm;
    for (const s of [-1, 1]) {
      const sh: V3 = [s * tw * 0.7, torsoY - th * 0.05 + Math.sin(tilt) * half * 0.7, torsoZ + half * 0.72];
      const el: V3 = [sh[0] + s * 0.004, sh[1] - arm * 0.55, sh[2] + arm * 0.35];
      const hand: V3 = [el[0], el[1] - arm * 0.2, el[2] + arm * 0.45];
      body.seg(G.cyl, BODY, sh, el, S.armR);
      body.seg(G.taper, BODY, el, hand, S.armR);
      // Palms face one another, not the ground; fingers curl in the vertical plane.
      body.add(G.sphere, BODY, hand, [S.armR * 0.65, S.armR * 1.2, S.armR * 1.6]);
      for (let k = 0; k < anatomy.handDigits; k++) {
        const offset = (k - (anatomy.handDigits - 1) / 2) * S.armR * 0.65;
        const base: V3 = [hand[0] + offset, hand[1], hand[2] + S.armR];
        const bend: V3 = [base[0], base[1] - S.armR, base[2] + S.armR * 2];
        const tip: V3 = [base[0], bend[1] - (f.claws ? 0.075 : S.armR * 2), bend[2] + S.armR];
        body.seg(G.taper, BODY, bend, base, S.armR * 0.32);
        body.seg(G.taper, anatomy.handClaws ? BONE : BODY, tip, bend, S.armR * 0.25);
      }
      if (anatomy.feathered && anatomy.wingFeathers) for (let k = 0; k < 9; k++) {
        const t = k / 8;
        const base: V3 = [el[0], el[1] + (hand[1] - el[1]) * t, el[2] + (hand[2] - el[2]) * t];
        body.tri(ACC, [base[0] - 0.004, base[1], base[2]], [base[0] + 0.004, base[1] + 0.006, base[2]], [base[0] + s * arm * 0.12, base[1] - arm * 0.18, base[2] - arm * (0.65 + 0.2 * t)]);
      }
    }
  }

  if (f.sail) body.add(G.hemi, ACC, [0, backY(torsoZ) - th * 0.15, torsoZ - half * 0.05], [0.006, f.sail + th * 0.15, half * 0.95]);
  if (spec.id === "deinocheirus") body.add(G.hemi, BODY, [0, backY(torsoZ) - th * 0.2, torsoZ + half * 0.1], [tw * 0.7, 0.05, half * 0.55]);
  if (f.plates) {
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const z = torsoZ + half * 0.8 - t * half * 1.9;
      const ph = 0.03 + Math.sin(t * Math.PI) * 0.05;
      body.add(G.box, ACC, [(i % 2 ? 1 : -1) * tw * 0.22, backY(z) - 0.01 + ph * 0.3, z], [0.006, ph, ph], [Math.PI / 4, 0, (i % 2 ? -1 : 1) * 0.12]);
    }
  }
  if (f.club) {
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 0, 1]) {
        const z = torsoZ + half * 0.75 - (i / 4) * half * 1.5;
        body.add(G.cone, ACC, [s * tw * 0.55, backY(z) - th * 0.12 + (s === 0 ? 0.01 : 0), z], [0.014, 0.025, 0.014], [0, 0, -s * 0.5]);
      }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = torsoZ + half * 0.6 - i * half * 0.4;
      body.add(G.cone, BONE, [s * tw * 0.98, torsoY, z], [0.01, 0.035, 0.01], [0, 0, -s * 1.4]);
    }
  }
  if (f.scutes) {
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const z = torsoZ + half * 0.85 - (i / 8) * half * 1.8;
      body.add(G.box, ACC, [s * tw * 0.3, backY(z) - th * 0.12, z], [0.012, 0.01, 0.02]);
    }
  }
  if (anatomy.feathered || ptero) {
    // Silhouette plumage / short pycnofibres, baked into one body geometry.
    for (let i = 0; i < 8; i++) for (const side of [-1, 1]) {
      const z = torsoZ + half * 0.7 - i * half * 0.2;
      const fringe = ptero ? 0.007 : 0.018;
      body.tri(BODY, [side * tw * 0.55, backY(z) - th * 0.22, z + 0.01], [side * tw * 0.9, torsoY, z], [side * (tw + fringe), torsoY - fringe, z - fringe]);
      if (!ptero) body.tri(ACC, [side * tw * 0.2, backY(z) - 0.005, z + 0.01], [side * tw * 0.4, backY(z) - 0.01, z], [side * tw * 0.45, backY(z) + fringe, z - fringe]);
    }
  }

  // ---------- head ----------
  const head = new Parts();
  const upperTeeth = new Parts(), lowerTeeth = new Parts();
  const { len: hl, w: hw, h: hh } = S.head;
  head.add(G.sphere, BODY, [0, hh * 0.15, hl * 0.28], [hw, hh, hl * 0.36]);
  const snoutScale: Record<Shape["snout"], V3> = {
    normal: [hw * 1.5, hh * 1.1, hl * 0.62],
    long: [hw * 1.1, hh * 0.75, hl * 0.8],
    duck: [hw * 1.8, hh * 0.6, hl * 0.6],
    short: [hw * 1.4, hh * 1.0, hl * 0.45],
  };
  const sn = snoutScale[S.snout];
  if (ptero) {
    const baseZ = hl * 0.25, tipZ = hl * 1.35;
    head.tri(BODY, [-hw, hh * 0.35, baseZ], [hw, hh * 0.35, baseZ], [0, -hh * 0.12, tipZ]);
    head.tri(BODY, [-hw, hh * 0.35, baseZ], [0, -hh * 0.12, tipZ], [-hw, -hh * 0.3, baseZ]);
    head.tri(BODY, [hw, hh * 0.35, baseZ], [hw, -hh * 0.3, baseZ], [0, -hh * 0.12, tipZ]);
    head.tri(BELLY, [-hw, -hh * 0.3, baseZ], [0, -hh * 0.12, tipZ], [hw, -hh * 0.3, baseZ]);
  } else head.add(G.box, BODY, [0, hh * 0.05, hl * 0.3 + sn[2] * 0.5], sn, [0.06, 0, 0]);
  // tapering muzzle tip and cheek/jaw muscles
  if (!ptero) head.add(G.sphere, BODY, [0, hh * 0.02, hl * 0.3 + sn[2] * 0.95], [sn[0] * 0.42, sn[1] * 0.48, sn[2] * 0.22]);
  head.add(G.sphere, BODY, [0, -hh * 0.1, hl * 0.12], [hw * 1.08, hh * 0.85, hl * 0.25]);
  for (const s of [-1, 1]) {
    head.add(G.sphere, DARK, [s * sn[0] * 0.25, hh * 0.08 + sn[1] * 0.35, hl * 0.3 + sn[2] * 0.98], [hw * 0.08, hw * 0.06, hw * 0.1]);
    if (anatomy.teeth) {
      head.add(G.box, BODY, [s * hw * 0.7, hh * 0.72, hl * 0.32], [hw * 0.35, hh * 0.18, hl * 0.22], [0.15, 0, 0]);
      for (let k = 0; k < 7; k++)
        upperTeeth.add(G.cone, BONE, [s * sn[0] * 0.4, hh * 0.05 - sn[1] * 0.5, hl * 0.32 + (k / 6) * sn[2] * 0.9], [0.004, 0.012, 0.004], [Math.PI, 0, 0]);
    }
  }
  for (const s of [-1, 1]) {
    const ey = spec.plan === "crocodilian" ? hh * 0.9 : hh * 0.5;
    head.add(G.sphere, DARK, [s * hw * 0.82, ey, hl * 0.3], [hw * 0.2, hw * 0.2, hw * 0.2]);
  }
  if (f.browHorns) for (const s of [-1, 1]) head.add(G.cone, ACC, [s * hw * 0.85, hh * 0.95, hl * 0.22], [0.012, 0.045, 0.012], [0, 0, -s * 0.9]);
  if (f.eyeCrests) for (const s of [-1, 1]) head.add(G.cone, ACC, [s * hw * 0.55, hh * 0.85, hl * 0.4], [0.008, 0.022, 0.008], [0.3, 0, 0]);
  if (f.headCrest) head.add(G.box, ACC, [0, hh * 0.85, hl * 0.5], [0.006, hh * 0.7, hl * 0.55]);
  if (f.tubeCrest) head.seg(G.taper, ACC, [0, hh * 0.5, hl * 0.2], [0, hh * 0.5 + 0.08, -0.1], 0.013);
  if (f.frillHorns) {
    head.add(G.sphere, ACC, [0, hh * 0.9, -hl * 0.05], [hw * 2.2, hh * 2.0, 0.012], [-0.55, 0, 0]);
    for (const s of [-1, 1]) head.add(G.cone, BONE, [s * hw * 0.5, hh * 0.9, hl * 0.4], [0.012, 0.11, 0.012], [1.05, 0, 0]);
    head.add(G.cone, BONE, [0, hh * 0.55, hl * 0.82], [0.01, 0.035, 0.01], [0.4, 0, 0]);
  }
  if (f.frillSpikes) {
    const fy = hh * 0.9, fz = -hl * 0.05, fr = hh * 1.7;
    head.add(G.sphere, ACC, [0, fy, fz], [hw * 1.9, fr, 0.012], [-0.55, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = -1.15 + (i / 5) * 2.3;
      const ex = Math.sin(a) * hw * 1.8, ey = Math.cos(a) * fr;
      head.add(G.cone, BONE, [ex, fy + ey * Math.cos(0.55), fz - ey * Math.sin(0.55)], [0.008, 0.06, 0.008], [-0.55, 0, -a]);
    }
    head.add(G.cone, BONE, [0, hh * 0.6, hl * 0.8], [0.013, 0.09, 0.013], [0.35, 0, 0]);
  }
  if (f.pteroCrest) head.add(G.cone, ACC, [0, hh * 0.75, -hl * 0.2], [0.006, hl * 0.8, hh * 1.1], [-1.3, 0, 0]);
  if (f.beak) head.add(G.cone, BONE, [0, -hh * 0.15, hl * 0.78], [hw * 0.5, hh * 0.6, hw * 0.5], [2.4, 0, 0]);
  if (spec.plan === "ceratopsian" || spec.plan === "hadrosaur" || spec.plan === "stegosaur")
    head.add(G.cone, BONE, [0, -hh * 0.2, hl * 0.3 + sn[2] * 0.95], [hw * 0.6, hh * 0.5, hw * 0.6], [2.2, 0, 0]);

  const jawPivot: V3 = [0, -hh * 0.35, hl * 0.12];
  const jaw = new Parts();
  if (ptero) {
    jaw.tri(BELLY, [-hw * 0.9, 0, hl * 0.1], [0, -hh * 0.05, hl * 1.23], [hw * 0.9, 0, hl * 0.1]);
    jaw.tri(BODY, [-hw * 0.9, 0, hl * 0.1], [0, -hh * 0.35, hl * 0.2], [0, -hh * 0.05, hl * 1.23]);
    jaw.tri(BODY, [hw * 0.9, 0, hl * 0.1], [0, -hh * 0.05, hl * 1.23], [0, -hh * 0.35, hl * 0.2]);
  } else jaw.add(G.box, BELLY, [0, -hh * 0.12, sn[2] * 0.55 + hl * 0.1], [sn[0] * 0.85, hh * 0.32, sn[2] * 0.95 + hl * 0.1]);
  if (anatomy.teeth) for (const side of [-1, 1]) for (let k = 0; k < 7; k++)
    lowerTeeth.add(G.cone, BONE, [side * sn[0] * 0.38, hh * 0.04, hl * 0.16 + (k / 6) * sn[2] * 0.9], [0.003, 0.01, 0.003]);

  // ---------- tail ----------
  const tailPivot: V3 = [0, torsoY + th * 0.1 - Math.sin(tilt) * half * 0.8, torsoZ - half * 0.78];
  const tail: DinoRig["tail"] = [];
  let r = S.tail.r;
  S.tail.lens.forEach((len, i) => {
    const p = new Parts();
    p.seg(G.tail, BODY, [0, 0, -len], [0, 0, 0], r);
    p.add(G.sphere, BODY, [0, 0, 0], [r, r, r]);
    const last = i === S.tail.lens.length - 1;
    if (f.plates && i === 0) for (let k = 0; k < 3; k++) {
      const ph = 0.04 - k * 0.01;
      p.add(G.box, ACC, [0, r * 0.8 + ph * 0.2, -len * (0.2 + k * 0.3)], [0.006, ph, ph], [Math.PI / 4, 0, 0]);
    }
    if (f.plates && last) for (const s of [-1, 1]) for (const k of [0.4, 0.8]) p.add(G.cone, BONE, [s * r * 0.8, r * 0.6, -len * k], [0.008, 0.06, 0.008], [-0.5, 0, -s * 1.0]);
    if (f.club && last) p.add(G.sphere, ACC, [0, 0, -len], [0.05, 0.03, 0.04]);
    if (anatomy.feathered && last) for (let k = -4; k <= 4; k++)
      p.tri(ACC, [k * r * 0.3 - 0.004, r * 0.4, -len * 0.3], [k * r * 0.3 + 0.004, r * 0.4, -len * 0.3], [k * r * 0.85, r * 0.4, -len * 1.1]);
    if (anatomy.bristles && i < 2) for (let k = 0; k < 8; k++)
      p.seg(G.taper, ACC, [0, r + 0.035, -len * k / 8 - 0.01], [0, r * 0.85, -len * k / 8], 0.0012);
    if (f.scutes) for (let k = 0; k < 3; k++) p.add(G.box, ACC, [0, r * 0.85, -len * (0.15 + k * 0.3)], [0.008, 0.012, 0.015]);
    if (anatomy.spinosaur) {
      p.add(G.hemi, BODY, [0, 0, -len * 0.5], [0.008, r * 2.5, len * 0.62]);
      p.add(G.hemi, BELLY, [0, 0, -len * 0.5], [0.007, r * 1.3, len * 0.6], [Math.PI, 0, 0]);
    }
    tail.push({ geom: p.merge(), len });
    r *= 0.62;
  });

  // ---------- legs ----------
  const legs: LegRig[] = [];
  // Bipeds stand on their toes (digitigrade): thigh forward, shin back, long
  // metatarsus forward again, three toes. Quadrupeds get column legs with pads.
  const raptorClaw = spec.plan === "raptor";
  const mkLeg = (h: number, lr: number, sprawl: number, front: boolean, side: number) => {
    const p = new Parts();
    const toes = (ax: number, az: number, r: number) => {
      for (const k of (raptorClaw ? [0, side] : [-1, 0, 1])) {
        const tip: V3 = [ax + k * r * 0.9, -h + r * 0.25, az + r * (k === 0 ? 3.4 : 2.6)];
        p.seg(G.taper, BODY, tip, [ax + k * r * 0.4, -h + r * 0.4, az], r * 0.42);
        p.add(G.cone, BONE, [tip[0], tip[1], tip[2] + r * 0.35], [r * 0.25, r * 0.8, r * 0.25], [Math.PI / 2, 0, 0]);
      }
    };
    if (!S.quad || (!front && spec.plan === "hadrosaur")) {
      p.add(G.sphere, BODY, [0, -h * 0.12, h * 0.03], [lr * 2.0, h * 0.25, lr * 2.6]); // drumstick thigh
      const knee: V3 = [0, -h * 0.42, h * 0.16];
      const ankle: V3 = [0, -h * 0.8, -h * 0.08];
      const foot: V3 = [0, -h + lr * 0.4, h * 0.02];
      p.seg(G.taper, BODY, ankle, knee, lr * 0.8);
      p.add(G.sphere, BODY, knee, [lr * 0.95, lr * 0.95, lr * 0.95]);
      p.seg(G.taper, BODY, foot, ankle, lr * 0.5);
      p.add(G.sphere, BODY, ankle, [lr * 0.55, lr * 0.55, lr * 0.55]);
      toes(foot[0], foot[2], lr * 0.85);
      if (raptorClaw) {
        const base: V3 = [-side * lr * 0.8, -h + lr * 1.4, foot[2] + lr * 0.4];
        const bend: V3 = [base[0], base[1] + lr * 1.8, base[2] + lr * 1.1];
        p.seg(G.taper, BONE, bend, base, lr * 0.28);
        p.seg(G.taper, BONE, [base[0], base[1] + lr * 0.2, base[2] + lr * 1.8], bend, lr * 0.18);
      }
    } else {
      p.add(G.sphere, BODY, [sprawl * h * 0.3, -h * 0.15, 0], [lr * 1.8, h * 0.28, lr * 2.1]);
      const knee: V3 = [sprawl * h * 0.9, -h * 0.52, front ? -h * 0.02 : h * 0.05];
      const ankle: V3 = [sprawl * h * 1.1, -h + lr * 0.6, 0];
      p.seg(G.taper, BODY, knee, [0, 0, 0], lr);
      p.seg(G.taper, BODY, ankle, knee, lr * 0.82);
      if (spec.plan === "sauropod" || spec.plan === "stegosaur" || spec.plan === "ankylosaur" || spec.plan === "ceratopsian") {
        p.add(G.cyl, BODY, [ankle[0], -h + lr * 0.35, ankle[2] + lr * 0.2], [lr * 1.15, lr * 0.7, lr * 1.25]); // elephant-like pad
        // Sauropod hands form a column: titanosaur hands have no external claws.
        const nails = anatomy.sauropod && front ? [] : [-1, 0, 1];
        for (const k of nails) p.add(G.sphere, BONE, [ankle[0] + k * lr * 0.6, -h + lr * 0.15, ankle[2] + lr * 1.2], [lr * 0.25, lr * 0.2, lr * 0.25]);
        if (spec.id === "brachiosaurus" && front) p.add(G.cone, BONE, [-side * lr, -h + lr * 0.25, lr * 0.7], [lr * 0.3, lr, lr * 0.3], [Math.PI / 2, 0, 0]);
      } else toes(ankle[0], ankle[2], lr * 0.75);
    }
    return p.merge();
  };
  const sp = S.sprawl ? 1 : 0;
  if (S.quad) {
    for (const s of [-1, 1]) {
      legs.push({ pivot: [s * tw * 0.72, S.frontHip, torsoZ + half * 0.65], geom: mkLeg(S.frontHip, S.legR * 0.85, s * sp, true, s), front: true, side: s });
      legs.push({ pivot: [s * tw * 0.7, S.hip, torsoZ - half * 0.6], geom: mkLeg(S.hip, S.legR, s * sp, false, s), front: false, side: s });
    }
  } else {
    for (const s of [-1, 1]) legs.push({ pivot: [s * tw * 0.78, S.hip, torsoZ - half * 0.12], geom: mkLeg(S.hip, S.legR, 0, false, s), front: false, side: s });
  }

  // ---------- wings (membrane from the long arm to the hind body) ----------
  const wings: WingRig[] = [];
  if (ptero) {
    const span = f.wingSpan ?? 1;
    const sy = torsoY + th * 0.25 + Math.sin(tilt) * half * 0.6;
    const sz = torsoZ + half * 0.55;
    for (const s of [-1, 1]) {
      const p = new Parts();
      const elbow: V3 = [s * span * 0.28, 0.01, 0.04];
      const wrist: V3 = [s * span * 0.46, 0.015, 0.06];
      const tip: V3 = [s * span, -0.01, -0.1];
      const midTrail: V3 = [s * span * 0.5, -0.01, -half * 0.9];
      const root: V3 = [s * tw * 0.2, -th * 0.4, -half * 1.5];
      p.seg(G.cyl, BODY, [0, 0, 0], elbow, S.armR * 1.3);
      p.seg(G.taper, BODY, wrist, elbow, S.armR);
      p.seg(G.taper, BODY, tip, wrist, S.armR * 0.7);
      for (const k of [-1, 0, 1]) p.add(G.cone, BONE, [wrist[0], wrist[1] - 0.01, wrist[2] + 0.02 + k * 0.006], [0.004, 0.03, 0.004], [2.5, 0, 0]);
      p.tri(ACC, [0, 0, 0], wrist, midTrail);
      p.tri(ACC, [0, 0, 0], midTrail, root);
      p.tri(ACC, wrist, tip, midTrail);
      wings.push({ pivot: [s * tw * 0.6, sy, sz], geom: p.merge(), side: s });
    }
  }

  return {
    body: body.merge(),
    wings,
    headPivot: neckEnd,
    head: head.merge(),
    jawPivot,
    jaw: jaw.merge(),
    tailPivot,
    tailDroop: S.tail.droop,
    tail,
    legs,
    hip: S.hip,
    quad: S.quad,
    stiffTail: anatomy.stiffTail,
    teeth: anatomy.teeth ? { upper: upperTeeth.merge(), lower: lowerTeeth.merge(), covered: anatomy.lips } : null,
  };
}

export const DINO_MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0 });

/** The shared dinosaur material, with the scale texture attached on first use (browser only). */
export function dinoMaterial() {
  if (!DINO_MATERIAL.map && typeof document !== "undefined") {
    DINO_MATERIAL.map = skinTexture();
    DINO_MATERIAL.needsUpdate = true;
  }
  return DINO_MATERIAL;
}
