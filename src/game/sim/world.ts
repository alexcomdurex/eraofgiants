// World generation — deterministic, plain TS.
export const WORLD_HALF = 800; // world spans -800..800 on X and Z
export const WATER_LEVEL = 0;

export type Biome = "desert" | "coast" | "temperate" | "sequoia" | "badlands" | "savanna" | "ocean" | "snow";

export const BIOME_NAMES: Record<Biome, string> = {
  desert: "Deserto",
  coast: "Costa",
  temperate: "Floresta Temperada",
  sequoia: "Sequoias",
  badlands: "Badlands",
  savanna: "Savana",
  ocean: "Mar Aberto",
  snow: "Neve",
};

// ---------- noise ----------
function hash(x: number, z: number) {
  let h = (x * 374761393 + z * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function smooth(t: number) {
  return t * t * (3 - 2 * t);
}
export function valueNoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = smooth(x - xi), zf = smooth(z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
}
export function fbm(x: number, z: number, oct = 3) {
  let s = 0, amp = 1, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += valueNoise(x * f, z * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return s / norm;
}
export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------- layout ----------
const COAST_START = 330;
const OCEAN_START = 470;

export const LAKES = [
  { x: -40, z: 60, r: 38 }, // savanna watering hole
  { x: 180, z: -60, r: 30 },
  { x: -420, z: -420, r: 42 }, // sequoia lake
  { x: 120, z: -420, r: 36 }, // temperate lake
  { x: -460, z: 0, r: 28 },
  { x: -440, z: 470, r: 24 }, // desert oasis
  { x: 150, z: 460, r: 26 }, // badlands pool
];

// Rivers: polylines from inland lakes down to the sea (x > COAST_START).
// Half-width grows downstream; the bed sits below sea level so the water plane fills it.
export const RIVERS: { name: string; pts: [number, number][] }[] = [
  { name: "Rio das Sequoias", pts: [[-420, -420], [-300, -350], [-150, -330], [0, -380], [120, -420], [250, -340], [360, -260], [470, -220]] },
  { name: "Rio da Savana", pts: [[-460, 0], [-330, 30], [-180, 70], [-40, 60], [70, -10], [180, -60], [290, -20], [380, 20], [480, 40]] },
  { name: "Rio do Cânion", pts: [[-440, 470], [-320, 400], [-180, 390], [-20, 430], [150, 460], [270, 390], [370, 330], [480, 300]] },
];
const RIVER_W0 = 6, RIVER_W1 = 14;
const RIVER_BED = -6.5;
type RSeg = { ax: number; az: number; bx: number; bz: number; w0: number; w1: number; minx: number; maxx: number; minz: number; maxz: number };
const RSEGS: RSeg[] = [];
for (const r of RIVERS) {
  const n = r.pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = r.pts[i]!, [bx, bz] = r.pts[i + 1]!;
    const w0 = RIVER_W0 + (RIVER_W1 - RIVER_W0) * (i / n), w1 = RIVER_W0 + (RIVER_W1 - RIVER_W0) * ((i + 1) / n);
    const pad = w1 * 3 + 20;
    RSEGS.push({ ax, az, bx, bz, w0, w1, minx: Math.min(ax, bx) - pad, maxx: Math.max(ax, bx) + pad, minz: Math.min(az, bz) - pad, maxz: Math.max(az, bz) + pad });
  }
}

/** Distance to the nearest river centre line in river half-widths (< 1 = in the channel). */
export function riverDist(x: number, z: number): number {
  // gentle meanders
  const px = x + Math.sin(z * 0.021) * 11 + Math.sin(z * 0.057) * 4;
  const pz = z + Math.sin(x * 0.019) * 11 + Math.sin(x * 0.061) * 4;
  let best = Infinity;
  for (const s of RSEGS) {
    if (px < s.minx || px > s.maxx || pz < s.minz || pz > s.maxz) continue;
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(px - (s.ax + dx * t), pz - (s.az + dz * t)) / (s.w0 + (s.w1 - s.w0) * t);
    if (d < best) best = d;
  }
  return best;
}

export function inRiver(x: number, z: number) {
  return riverDist(x, z) < 1.1;
}

function warp(x: number, z: number) {
  return {
    wx: x + (fbm(x * 0.004 + 11, z * 0.004) - 0.5) * 140,
    wz: z + (fbm(x * 0.004, z * 0.004 + 7) - 0.5) * 140,
  };
}

export function biomeAt(x: number, z: number): Biome {
  const { wx, wz } = warp(x, z);
  if (wx > OCEAN_START) return "ocean";
  if (wx > COAST_START) return "coast";
  if (wz < -560) return "snow";
  if (wz < -230) return wx < -150 ? "sequoia" : "temperate";
  if (wz > 230) return wx < -120 ? "desert" : "badlands";
  return wx < -330 ? "temperate" : "savanna";
}

function baseHeight(x: number, z: number) {
  return 2 + fbm(x * 0.006, z * 0.006, 4) * 14;
}

export function heightAt(x: number, z: number): number {
  const { wx, wz } = warp(x, z);
  let h = baseHeight(x, z);
  const b = biomeAt(x, z);

  // Badlands mesas: terraced plateaus
  const bad = smoothstep(180, 280, wz) * smoothstep(-160, -60, wx);
  if (bad > 0) {
    const m = fbm(x * 0.012 + 50, z * 0.012, 3);
    const mesa = m > 0.55 ? 22 + Math.floor((m - 0.55) * 60) * 4 : m > 0.48 ? (m - 0.48) * 300 : 0;
    h += mesa * bad;
  }
  // Desert dunes
  const des = smoothstep(180, 280, wz) * (1 - smoothstep(-200, -80, wx));
  if (des > 0) h += Math.abs(Math.sin(x * 0.05 + fbm(x * 0.02, z * 0.02) * 6)) * 4 * des;
  // Sequoia hills are taller
  if (b === "sequoia") h += fbm(x * 0.01, z * 0.01) * 6;
  // Snowy mountains rise in the far north
  const snow = 1 - smoothstep(-600, -520, wz);
  if (snow > 0) h += (6 + fbm(x * 0.008 + 30, z * 0.008, 4) * 30) * snow;

  // Lakes
  for (const l of LAKES) {
    const d = Math.hypot(x - l.x, z - l.z) / l.r;
    if (d < 1.6) h = -10 + (h + 10) * smoothstep(0.55, 1.6, d);
  }

  // Rivers carve channels (and canyons through the mesas)
  const rd = riverDist(x, z);
  if (rd < 2.4) h = Math.min(h, RIVER_BED + (h - RIVER_BED) * smoothstep(0.55, 2.4, rd));

  // Coast → open sea
  const c = smoothstep(COAST_START - 20, OCEAN_START, wx);
  if (c > 0) h = h * (1 - c) + -6 * c;
  const o = smoothstep(OCEAN_START, OCEAN_START + 140, wx);
  if (o > 0) h = h * (1 - o) + -32 * o;
  // Outer rim: everything beyond the edges falls to sea
  const rim = smoothstep(WORLD_HALF - 60, WORLD_HALF + 40, Math.max(Math.abs(x), Math.abs(z)));
  if (rim > 0) h = h * (1 - rim) + -30 * rim;
  return h;
}

export function isWater(x: number, z: number) {
  return heightAt(x, z) < WATER_LEVEL - 0.3;
}

// ---------- seeded rng ----------
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- vegetation layout ----------
export type PropKind =
  | "conifer" | "oak" | "sequoia" | "acacia" | "palm" | "cactus" | "rock" | "bush" | "fern" | "coral" | "kelp";
export type Prop = { kind: PropKind; x: number; y: number; z: number; s: number; r: number; c: number };

const DENSITY: Record<Biome, Partial<Record<PropKind, number>>> = {
  temperate: { conifer: 0.5, oak: 0.45, bush: 0.5, fern: 0.4, rock: 0.05 },
  sequoia: { sequoia: 0.45, conifer: 0.15, fern: 0.7, bush: 0.25 },
  savanna: { acacia: 0.12, bush: 0.35, rock: 0.04 },
  desert: { cactus: 0.14, rock: 0.1 },
  badlands: { rock: 0.2, cactus: 0.05, bush: 0.05 },
  coast: { palm: 0.2, bush: 0.15, coral: 1.6, kelp: 1.0 },
  ocean: { coral: 0.25, kelp: 0.35 },
  snow: { conifer: 0.3, rock: 0.15 },
};

export function generateProps(seed = 7): Prop[] {
  const rand = rng(seed);
  const props: Prop[] = [];
  const CELL = 14;
  for (let gx = -WORLD_HALF; gx < WORLD_HALF; gx += CELL) {
    for (let gz = -WORLD_HALF; gz < WORLD_HALF; gz += CELL) {
      const x = gx + rand() * CELL;
      const z = gz + rand() * CELL;
      const biome = biomeAt(x, z);
      const y = heightAt(x, z);
      const dens = DENSITY[biome];
      for (const k in dens) {
        const kind = k as PropKind;
        const p = dens[kind]!;
        if (rand() > p * 0.6) continue;
        const ox = x + (rand() - 0.5) * CELL * 0.8;
        const oz = z + (rand() - 0.5) * CELL * 0.8;
        const oy = heightAt(ox, oz);
        const underwater = kind === "coral" || kind === "kelp";
        if (underwater ? oy > -1.2 || oy < -28 : oy < 0.6) continue;
        if (kind === "palm" && oy > 5) continue;
        props.push({ kind, x: ox, y: oy, z: oz, s: 0.7 + rand() * 0.7, r: rand() * Math.PI * 2, c: rand() });
      }
      void y;
    }
  }
  return props;
}

// Trunk collision radius per prop (meters, before scale)
export const COLLIDE_R: Partial<Record<PropKind, number>> = {
  sequoia: 2.6, conifer: 0.6, oak: 0.7, acacia: 0.5, palm: 0.4, cactus: 0.5, rock: 1.8,
};

// Spatial hash for nearby queries
export class PropGrid {
  cell = 24;
  map = new Map<string, Prop[]>();
  constructor(props: Prop[]) {
    for (const p of props) {
      const key = this.key(p.x, p.z);
      const arr = this.map.get(key);
      if (arr) arr.push(p);
      else this.map.set(key, [p]);
    }
  }
  key(x: number, z: number) {
    return `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
  }
  near(x: number, z: number, out: Prop[] = []) {
    out.length = 0;
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const arr = this.map.get(`${cx + i},${cz + j}`);
        if (arr) for (const p of arr) out.push(p);
      }
    return out;
  }
}

export function spawnPoint(seedish: number, diet: "herbivore" | "carnivore", aquatic: boolean) {
  const rand = rng(seedish);
  for (let i = 0; i < 400; i++) {
    const x = (rand() - 0.5) * 2 * 600;
    const z = (rand() - 0.5) * 2 * 600;
    const h = heightAt(x, z);
    if (aquatic) {
      // near water
      if (h > 0.5 && h < 3 && (isWater(x + 12, z) || isWater(x - 12, z) || isWater(x, z + 12) || isWater(x, z - 12)))
        return { x, z };
    } else if (h > 1 && h < 18) {
      const b = biomeAt(x, z);
      if (diet === "herbivore" && (b === "savanna" || b === "temperate")) return { x, z };
      if (diet === "carnivore" && b !== "ocean") return { x, z };
    }
  }
  return { x: -40, z: 0 };
}
