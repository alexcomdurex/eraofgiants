// Procedural canvas textures (no image files). Each is built once, lazily, in the browser.
import * as THREE from "three";

type Draw = (img: ImageData, size: number, rand: () => number) => void;

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise on a `cells`×`cells` lattice, sampled at u,v in [0,1). */
function lattice(cells: number, rand: () => number) {
  const g = Array.from({ length: cells * cells }, () => rand());
  const at = (i: number, j: number) => g[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)]!;
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells;
    const i = Math.floor(x), j = Math.floor(y);
    const fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

function fbmT(octaves: number[], rand: () => number) {
  const ls = octaves.map((c) => lattice(c, rand));
  return (u: number, v: number) => {
    let s = 0, amp = 0.5, tot = 0;
    for (const l of ls) { s += l(u, v) * amp; tot += amp; amp *= 0.5; }
    return s / tot;
  };
}

function make(size: number, seed: number, draw: Draw, color = true) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  draw(img, size, seeded(seed));
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const put = (img: ImageData, i: number, v: number) => {
  const b = Math.max(0, Math.min(255, v * 255));
  img.data[i * 4] = b; img.data[i * 4 + 1] = b; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
};

const cache = new Map<string, THREE.Texture>();
function once(key: string, build: () => THREE.Texture) {
  let t = cache.get(key);
  if (!t) { t = build(); cache.set(key, t); }
  return t;
}

/** Ground grain: soil speckle, small pebbles and grass tufts, mean ≈ 0.9 so vertex colors stay readable. */
export const groundTexture = () => once("ground", () => make(512, 11, (img, n, rand) => {
  const f = fbmT([8, 16, 32, 64], rand);
  const pebbles = Array.from({ length: 140 }, () => ({ x: rand(), y: rand(), r: 1.5 + rand() * 3.5, d: rand() < 0.5 ? -0.14 : 0.1 }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    let val = 0.78 + f(u, v) * 0.24 + (rand() - 0.5) * 0.1;
    for (const p of pebbles) {
      let dx = Math.abs(x - p.x * n), dy = Math.abs(y - p.y * n);
      dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy);
      const d = Math.hypot(dx, dy);
      if (d < p.r) val += p.d * (1 - d / p.r);
    }
    put(img, y * n + x, val);
  }
}));

/** Reptile scales: a staggered cell grid, light centres and dark seams, plus mottling. */
export const skinTexture = () => once("skin", () => make(256, 23, (img, n, rand) => {
  const mott = fbmT([4, 8, 16], rand);
  const cells = 16;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * cells, v = (y / n) * cells * 1.15;
    const row = Math.floor(v);
    const uu = u + (row % 2) * 0.5;
    const fx = uu - Math.floor(uu) - 0.5, fy = v - row - 0.5;
    const d = Math.max(Math.abs(fx) * 1.1 + Math.abs(fy) * 0.55, Math.abs(fy));
    const scale = 1 - Math.pow(Math.min(1, d * 2), 3) * 0.32;
    put(img, y * n + x, (0.72 + mott(x / n, y / n) * 0.3) * scale + (rand() - 0.5) * 0.04);
  }
}));

/** Bark: vertical fibres and ridges (v runs along the trunk). */
export const barkTexture = () => once("bark", () => make(256, 37, (img, n, rand) => {
  const f = fbmT([4, 8, 16], rand);
  const ridges = lattice(24, rand);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    const warp = f(u, v) * 0.08;
    const r = ridges(u + warp, v * 0.04);
    const groove = Math.pow(Math.abs(Math.sin((u + warp) * Math.PI * 14)), 0.6);
    put(img, y * n + x, 0.55 + groove * 0.3 + r * 0.15 + (rand() - 0.5) * 0.06);
  }
}));

/** Leaves: blotchy clusters with dark gaps. */
export const foliageTexture = () => once("foliage", () => make(256, 41, (img, n, rand) => {
  const f = fbmT([8, 16, 32], rand);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const val = f(x / n, y / n);
    put(img, y * n + x, 0.62 + Math.min(1, Math.max(0, (val - 0.35) * 2.4)) * 0.38 + (rand() - 0.5) * 0.08);
  }
}));

/** Stone: cracked, layered rock. */
export const rockTexture = () => once("rock", () => make(256, 53, (img, n, rand) => {
  const f = fbmT([4, 8, 16, 32], rand);
  const crack = lattice(12, rand);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n;
    const c = Math.abs(crack(u, v) - 0.5) < 0.025 ? -0.25 : 0;
    put(img, y * n + x, 0.68 + f(u, v) * 0.3 + c + Math.sin(v * Math.PI * 10 + f(u, v) * 6) * 0.04);
  }
}));

/** Water ripples as a tangent-space normal map (linear, not sRGB). */
export const waterNormals = () => once("water", () => make(256, 67, (img, n, rand) => {
  const f = fbmT([4, 8, 16, 32], rand);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = f(x / n, y / n);
  const H = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)]!;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 6, dy = (H(x, y + 1) - H(x, y - 1)) * 6;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * n + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
}, false));

/** Same texture image, different tiling (texture.repeat is per texture object). */
export function tiled(t: THREE.Texture, rx: number, ry = rx) {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}
