// Small wild animals — giant insects, early birds and lizards. Not playable: they wander near the
// player, scatter when something big (or fast) comes close, and are food for small predators.
// Simulated locally around each player (not synced), like the dinosaur bots. Plain TS.
import { WORLD_HALF, biomeAt, heightAt, inRiver, type Biome } from "./world";

export type CritterKind = "insect" | "bird" | "lizard";
export type CritterState = "idle" | "move" | "flee" | "gone";
export type Critter = {
  id: number;
  kind: CritterKind;
  variant: number; // colour variant 0..2
  x: number; y: number; z: number;
  heading: number;
  speed: number;
  alt: number; // height above ground / water (insects hover, birds fly away)
  state: CritterState;
  timer: number;
  rest: number; // > 0: just finished fleeing, ignores threats (lizards freeze — the chance to pounce)
  tx: number; tz: number;
  fleeX: number; fleeZ: number;
  phase: number;
};

export type CritterInfo = {
  name: string; label: string; article: "um" | "uma"; food: number;
  walk: number; run: number; flee: number; rest: number;
  scare: number; sizeFear: number; sprintFear: number;
};

export const CRITTER_INFO: Record<CritterKind, CritterInfo> = {
  insect: { name: "libélula gigante", label: "libélula", article: "uma", food: 6, walk: 1.8, run: 6, flee: 1.2, rest: 0.5, scare: 2, sizeFear: 0.3, sprintFear: 2.5 },
  lizard: { name: "lagarto", label: "lagarto", article: "um", food: 14, walk: 1.2, run: 8.5, flee: 1.4, rest: 1.2, scare: 3.5, sizeFear: 0.8, sprintFear: 4 },
  bird: { name: "ave primitiva", label: "ave", article: "uma", food: 18, walk: 0.9, run: 11, flee: 4, rest: 0.6, scare: 3.5, sizeFear: 0.6, sprintFear: 5 },
};

/** Only carnivores up to this body length (m) bother hunting critters. */
export const SMALL_PREDATOR_MAX = 4.5;
export const CRITTER_COUNT = 36;
const NEAR = 22, FAR = 110, DESPAWN = 150;
const HOVER = 1.4;
const BIRD_CRUISE = 12;
const TAU = Math.PI * 2;

const MIX: Record<Biome, [CritterKind, number][]> = {
  desert: [["lizard", 0.75], ["insect", 0.25]],
  badlands: [["lizard", 0.6], ["bird", 0.15], ["insect", 0.25]],
  savanna: [["lizard", 0.35], ["bird", 0.35], ["insect", 0.3]],
  coast: [["bird", 0.5], ["lizard", 0.25], ["insect", 0.25]],
  temperate: [["bird", 0.4], ["insect", 0.4], ["lizard", 0.2]],
  sequoia: [["insect", 0.5], ["bird", 0.4], ["lizard", 0.1]],
  snow: [["bird", 1]],
  ocean: [],
};

export function canHuntCritters(diet: "herbivore" | "carnivore", len: number) {
  return diet === "carnivore" && len <= SMALL_PREDATOR_MAX;
}

export function pickKind(biome: Biome, roll: number): CritterKind | null {
  let acc = 0;
  for (const [k, w] of MIX[biome]) {
    acc += w;
    if (roll < acc) return k;
  }
  return MIX[biome].at(-1)?.[0] ?? null;
}

export function scareRadius(kind: CritterKind, len: number, sprinting: boolean) {
  const i = CRITTER_INFO[kind];
  return i.scare + len * i.sizeFear + (sprinting ? i.sprintFear : 0);
}

function place(c: Critter, cx: number, cz: number, rand: () => number, minR = NEAR) {
  for (let i = 0; i < 12; i++) {
    const a = rand() * TAU, r = minR + rand() * (FAR - minR);
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    if (Math.abs(x) > WORLD_HALF - 30 || Math.abs(z) > WORLD_HALF - 30) continue;
    const h = heightAt(x, z);
    if (h < 0.5 || inRiver(x, z)) continue;
    const kind = pickKind(biomeAt(x, z), rand());
    if (!kind) continue;
    c.kind = kind; c.variant = Math.floor(rand() * 3);
    c.x = x; c.z = z; c.heading = rand() * TAU; c.speed = 0;
    c.alt = kind === "insect" ? HOVER : 0;
    c.y = h + c.alt;
    c.state = "idle"; c.timer = 1 + rand() * 4; c.rest = 0;
    c.tx = x; c.tz = z; c.fleeX = x; c.fleeZ = z; c.phase = rand() * 10;
    return true;
  }
  c.state = "gone"; c.timer = 1;
  return false;
}

export function createCritters(cx: number, cz: number, rand: () => number = Math.random, n = CRITTER_COUNT): Critter[] {
  const list: Critter[] = [];
  for (let i = 0; i < n; i++) {
    const c = { id: i, kind: "lizard", variant: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0, alt: 0, state: "gone", timer: 0, rest: 0, tx: 0, tz: 0, fleeX: 0, fleeZ: 0, phase: 0 } as Critter;
    place(c, cx, cz, rand, 6);
    list.push(c);
  }
  return list;
}

export type Watcher = { x: number; y: number; z: number; len: number; sprinting: boolean; alive: boolean };

export function stepCritters(list: Critter[], dt: number, w: Watcher, rand: () => number = Math.random) {
  for (const c of list) {
    c.phase += dt;
    if (c.state === "gone") {
      c.timer -= dt;
      if (c.timer <= 0) place(c, w.x, w.z, rand);
      continue;
    }
    const d = Math.hypot(c.x - w.x, c.z - w.z);
    if (d > DESPAWN) { place(c, w.x, w.z, rand); continue; }
    const info = CRITTER_INFO[c.kind];
    c.rest -= dt;

    if (w.alive && c.state !== "flee" && c.rest <= 0 && d < scareRadius(c.kind, w.len, w.sprinting)) {
      c.state = "flee";
      c.timer = info.flee * (0.8 + rand() * 0.5);
      c.fleeX = w.x; c.fleeZ = w.z;
    }

    let target = c.heading, want = 0;
    const overWater = heightAt(c.x, c.z) < 0.2;
    if (c.state === "flee") {
      c.timer -= dt;
      const zig = c.kind === "bird" ? 0 : Math.sin(c.phase * 7) * 0.7;
      target = Math.atan2(c.x - c.fleeX, c.z - c.fleeZ) + zig;
      want = info.run;
      if (c.timer <= 0 && !(c.kind === "bird" && overWater)) {
        c.state = "idle"; c.timer = 1 + rand() * 3; c.rest = info.rest * (0.8 + rand() * 0.6);
        c.tx = c.x; c.tz = c.z;
      }
    } else if (c.kind === "bird" && overWater) {
      want = info.run * 0.6; // keep flying until there is land below
    } else {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.timer = 2 + rand() * 5;
        if (rand() < 0.45) { c.state = "idle"; c.tx = c.x; c.tz = c.z; }
        else {
          const a = rand() * TAU, r = c.kind === "insect" ? 5 + rand() * 15 : 3 + rand() * 9;
          c.state = "move"; c.tx = c.x + Math.sin(a) * r; c.tz = c.z + Math.cos(a) * r;
        }
      }
      if (c.state === "move") {
        if (Math.hypot(c.tx - c.x, c.tz - c.z) < 0.5) c.state = "idle";
        else { target = Math.atan2(c.tx - c.x, c.tz - c.z); want = info.walk; }
      }
    }

    let dh = target - c.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    c.heading += dh * Math.min(1, dt * (c.state === "flee" ? 10 : 4));
    c.speed += (want - c.speed) * Math.min(1, dt * 6);

    const airborne = c.kind === "insect" || (c.kind === "bird" && c.alt > 0.5);
    const nx = c.x + Math.sin(c.heading) * c.speed * dt;
    const nz = c.z + Math.cos(c.heading) * c.speed * dt;
    const inside = Math.abs(nx) < WORLD_HALF - 20 && Math.abs(nz) < WORLD_HALF - 20;
    if (inside && (airborne || heightAt(nx, nz) > 0.2)) { c.x = nx; c.z = nz; }
    else { c.heading += Math.PI * (0.6 + rand() * 0.4); c.tx = c.x; c.tz = c.z; c.timer = 0; }

    if (c.kind === "insect") {
      const a = c.state === "flee" ? 2.6 : HOVER + Math.sin(c.phase * 1.3) * 0.4;
      c.alt += (a - c.alt) * Math.min(1, dt * 3);
    } else if (c.kind === "bird") {
      const a = c.state === "flee" ? BIRD_CRUISE : overWater ? Math.max(c.alt, 4) : 0;
      c.alt += Math.max(-3 * dt, Math.min(5 * dt, a - c.alt));
    } else c.alt = 0;
    c.y = Math.max(heightAt(c.x, c.z), 0) + c.alt;
  }
}

function dist3(c: Critter, x: number, y: number, z: number) {
  return Math.hypot(c.x - x, c.z - z, Math.max(0, Math.abs(c.y - y) - 1.5));
}

export function nearestCritter(list: Critter[], x: number, y: number, z: number) {
  let best: Critter | null = null, bd = Infinity;
  for (const c of list) {
    if (c.state === "gone") continue;
    const d = dist3(c, x, y, z);
    if (d < bd) { bd = d; best = c; }
  }
  return { critter: best, d: bd };
}

/** Grabs the nearest critter within `reach` (it is eaten whole and respawns later elsewhere). */
export function catchCritter(list: Critter[], x: number, y: number, z: number, reach: number, rand: () => number = Math.random) {
  const { critter, d } = nearestCritter(list, x, y, z);
  if (!critter || d > reach) return null;
  critter.state = "gone";
  critter.timer = 8 + rand() * 8;
  critter.speed = 0;
  return critter;
}
