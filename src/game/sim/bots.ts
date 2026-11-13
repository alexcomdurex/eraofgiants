// Bot AI — plain TS.
import { DINOS, type DinoSpec } from "../data/dinos";
import { attackDamage, bodyLength, maxHealth } from "./growth";
import { WORLD_HALF, heightAt, rng, spawnPoint } from "./world";

export type BotMode = "wander" | "flee" | "chase" | "dead";
export type Bot = {
  id: number;
  spec: DinoSpec;
  x: number; y: number; z: number;
  heading: number;
  growth: number;
  hp: number; maxHp: number;
  mode: BotMode;
  tx: number; tz: number;
  timer: number;
  attackCd: number;
  attackAnim: number;
  provoked: number;
  speed: number;
  meat: number;
  deadTime: number;
  swimming: boolean;
};

export type Target = {
  x: number; z: number; len: number; diet: "herbivore" | "carnivore"; alive: boolean;
};

const DEFENSIVE = new Set(["stegosaurus", "triceratops", "ankylosaurus", "deinocheirus", "edmontosaurus"]);
export const BOT_COUNT = 30;
const CARCASS_TIME = 150;

export function aquatic(spec: DinoSpec) {
  return spec.swim >= 1.5;
}

let rand = rng(1234);

function spawn(b: Bot, seed: number) {
  const p = spawnPoint(seed, b.spec.diet, aquatic(b.spec));
  b.x = p.x; b.z = p.z; b.y = heightAt(p.x, p.z);
  b.growth = 0.35 + rand() * 0.65;
  b.maxHp = maxHealth(b.spec, b.growth);
  b.hp = b.maxHp;
  b.mode = "wander";
  b.tx = b.x; b.tz = b.z; b.timer = 0;
  b.provoked = 0; b.attackCd = 0; b.attackAnim = 0; b.deadTime = 0; b.meat = 0; b.speed = 0;
}

export function createBots(seed = 99): Bot[] {
  rand = rng(seed);
  const bots: Bot[] = [];
  for (let i = 0; i < BOT_COUNT; i++) {
    const spec = DINOS[i % DINOS.length];
    const b = { id: i, spec, x: 0, y: 0, z: 0, heading: rand() * 6.28 } as Bot;
    spawn(b, seed * 31 + i * 977);
    bots.push(b);
  }
  return bots;
}

function canStand(spec: DinoSpec, len: number, x: number, z: number) {
  if (Math.abs(x) > WORLD_HALF - 20 || Math.abs(z) > WORLD_HALF - 20) return false;
  const h = heightAt(x, z);
  if (aquatic(spec)) return h > -14;
  return h > -len * 0.12;
}

export type BotEvents = { hitPlayer: (dmg: number, bot: Bot) => void };

export function stepBots(bots: Bot[], dt: number, player: Target, ev: BotEvents) {
  for (const b of bots) {
    const len = bodyLength(b.spec, b.growth);
    b.attackCd -= dt;
    b.provoked -= dt;
    b.attackAnim = Math.max(0, b.attackAnim - dt * 2.5);

    if (b.mode === "dead") {
      b.speed = 0;
      b.deadTime += dt;
      if (b.deadTime > CARCASS_TIME || b.meat <= 0) spawn(b, Math.floor(rand() * 1e9));
      continue;
    }

    const dx = player.x - b.x, dz = player.z - b.z;
    const d = Math.hypot(dx, dz);
    const reach = len * 0.45 + player.len * 0.4 + 1;

    // decide mode
    if (player.alive) {
      if (b.spec.diet === "carnivore") {
        const brave = len >= player.len * 0.6 || b.provoked > 0;
        if (b.mode === "chase" && d > 90) b.mode = "wander";
        else if (brave && d < 35 + len * 1.5) b.mode = "chase";
        else if (!brave && player.diet === "carnivore" && d < 25) b.mode = "flee";
        else if (b.mode === "flee" && d > 60) b.mode = "wander";
      } else {
        const defend = DEFENSIVE.has(b.spec.id) && b.provoked > 0 && len >= player.len * 0.5;
        if (defend) b.mode = "chase";
        else if ((player.diet === "carnivore" || b.provoked > 0) && d < 28 + len) b.mode = "flee";
        else if (b.mode !== "wander" && d > 70) b.mode = "wander";
      }
    } else if (b.mode !== "wander") b.mode = "wander";

    let target = b.heading;
    let spd = 0;
    const walk = b.spec.speed * (0.6 + 0.4 * b.growth);
    const run = b.spec.sprint * (0.6 + 0.4 * b.growth) * 0.85;

    if (b.mode === "chase") {
      target = Math.atan2(dx, dz);
      spd = d > reach ? run : 0;
      if (d <= reach && b.attackCd <= 0) {
        b.attackCd = 1.5;
        b.attackAnim = 1;
        ev.hitPlayer(attackDamage(b.spec, b.growth) * 0.6, b);
      }
    } else if (b.mode === "flee") {
      target = Math.atan2(-dx, -dz);
      spd = run;
    } else {
      b.timer -= dt;
      const tdx = b.tx - b.x, tdz = b.tz - b.z;
      if (b.timer <= 0 || Math.hypot(tdx, tdz) < 3) {
        b.timer = 6 + rand() * 10;
        if (rand() < 0.35) { b.tx = b.x; b.tz = b.z; } // idle for a while
        else {
          const a = rand() * Math.PI * 2, r = 20 + rand() * 50;
          b.tx = b.x + Math.sin(a) * r;
          b.tz = b.z + Math.cos(a) * r;
        }
      }
      if (Math.hypot(b.tx - b.x, b.tz - b.z) > 3) {
        target = Math.atan2(b.tx - b.x, b.tz - b.z);
        spd = walk;
      }
    }

    // turn
    let dh = target - b.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    b.heading += dh * Math.min(1, dt * 3);

    const h0 = heightAt(b.x, b.z);
    b.swimming = h0 < -len * 0.15;
    if (b.swimming) spd *= aquatic(b.spec) ? 1 : 0.5;
    b.speed += (spd - b.speed) * Math.min(1, dt * 4);

    const nx = b.x + Math.sin(b.heading) * b.speed * dt;
    const nz = b.z + Math.cos(b.heading) * b.speed * dt;
    if (canStand(b.spec, len, nx, nz)) { b.x = nx; b.z = nz; }
    else { b.heading += Math.PI * (0.5 + rand() * 0.5); b.tx = b.x; b.tz = b.z; b.timer = 0; }

    const h = heightAt(b.x, b.z);
    b.y = Math.max(h, -len * 0.12);
  }
}

export function hitBot(b: Bot, dmg: number) {
  if (b.mode === "dead") return false;
  b.hp -= dmg;
  b.provoked = 12;
  if (b.hp <= 0) {
    b.hp = 0;
    b.mode = "dead";
    b.deadTime = 0;
    b.meat = Math.round(bodyLength(b.spec, b.growth) * 25);
    return true;
  }
  return false;
}
