// Bot AI — plain TS.
import { DINOS, type DinoSpec } from "../data/dinos";
import { callRadius, type CallKind } from "./calls";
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
  calm: number; // > 0: trusts the player (won't hunt / won't run)
  scared: number; // > 0: runs from (fx, fz)
  fx: number; fz: number;
  callCd: number;
  roarAnim: number; // 1 → 0 while calling
  pendingCall: CallKind | null;
  callDelay: number;
  alt: number; // flyers: height above ground/sea
  cruise: number; // flyers: preferred cruising height
};

export type Target = {
  x: number; z: number; len: number; diet: "herbivore" | "carnivore"; alive: boolean;
  y?: number; airborne?: boolean;
};

const DEFENSIVE = new Set(["stegosaurus", "triceratops", "ankylosaurus", "deinocheirus", "edmontosaurus", "styracosaurus", "therizinosaurus", "brachiosaurus", "patagotitan", "euskelosaurus"]);
export const BOT_COUNT = 30;
const CARCASS_TIME = 150;

export function aquatic(spec: DinoSpec) {
  return spec.swim >= 1.5;
}

export function flyer(spec: DinoSpec) {
  return !!spec.fly;
}

/** Can a ground animal standing at height `botY` reach a player at `target.y`? */
export function canReach(botY: number, botLen: number, target: Target) {
  if (!target.airborne) return true;
  return (target.y ?? botY) - botY < botLen * 0.6 + 2;
}

function floorAt(x: number, z: number) {
  return Math.max(heightAt(x, z), 0);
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
  b.calm = 0; b.scared = 0; b.fx = 0; b.fz = 0; b.callCd = 0; b.roarAnim = 0; b.pendingCall = null; b.callDelay = 0;
  b.cruise = 22 + rand() * 40;
  b.alt = flyer(b.spec) ? b.cruise : 0;
  if (flyer(b.spec)) b.y = floorAt(b.x, b.z) + b.alt;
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
  if (flyer(spec)) return true;
  const h = heightAt(x, z);
  if (aquatic(spec)) return h > -14;
  return h > -len * 0.12;
}

export type BotEvents = { hitPlayer: (dmg: number, bot: Bot) => void; call?: (bot: Bot, kind: CallKind) => void };

function emitCall(b: Bot, kind: CallKind, ev: BotEvents, force = false) {
  if (!force && b.callCd > 0) return;
  b.callCd = 5 + rand() * 3;
  b.roarAnim = 1;
  ev.call?.(b, kind);
}

export function stepBots(bots: Bot[], dt: number, player: Target, ev: BotEvents) {
  for (const b of bots) {
    const len = bodyLength(b.spec, b.growth);
    b.attackCd -= dt;
    b.provoked -= dt;
    b.attackAnim = Math.max(0, b.attackAnim - dt * 2.5);
    b.roarAnim = Math.max(0, b.roarAnim - dt * 0.8);
    b.callCd -= dt;
    b.calm -= dt;
    b.scared -= dt;

    const fly = flyer(b.spec);
    if (b.mode === "dead") {
      b.speed = 0;
      if (fly) {
        // a dead flyer falls out of the sky
        b.alt = Math.max(0, b.alt - 18 * dt);
        b.y = Math.max(heightAt(b.x, b.z), -len * 0.12) + b.alt;
      }
      b.deadTime += dt;
      if (b.deadTime > CARCASS_TIME || b.meat <= 0) spawn(b, Math.floor(rand() * 1e9));
      continue;
    }

    const dx = player.x - b.x, dz = player.z - b.z;
    const d = Math.hypot(dx, dz);
    const reach = len * 0.45 + player.len * 0.4 + 1;
    const py = player.y ?? b.y;
    // flyers reach anything; ground animals can't bite a player flying above them
    const reachable = fly ? true : canReach(b.y, len, player);
    const closeY = fly ? Math.abs(py - b.y) < reach + 1 : reachable;

    if (b.pendingCall) {
      b.callDelay -= dt;
      if (b.callDelay <= 0) { emitCall(b, b.pendingCall, ev, true); b.pendingCall = null; }
    }

    // decide mode
    const prevMode = b.mode;
    if (b.scared > 0) b.mode = "flee";
    else if (b.scared + dt > 0 && b.mode === "flee") b.mode = "wander"; // fright just wore off
    if (b.scared > 0) {
      // keeps running from the call
    } else if (player.alive) {
      if (b.spec.diet === "carnivore") {
        const brave = len >= player.len * 0.6 || b.provoked > 0;
        if (b.mode === "chase" && (d > 90 || !reachable)) b.mode = "wander";
        else if (brave && reachable && b.calm <= 0 && d < 35 + len * 1.5) b.mode = "chase";
        else if (b.mode === "chase" && b.calm > 0) b.mode = "wander";
        else if (!brave && player.diet === "carnivore" && d < 25) b.mode = "flee";
        else if (b.mode === "flee" && d > 60) b.mode = "wander";
      } else {
        const defend = DEFENSIVE.has(b.spec.id) && b.provoked > 0 && len >= player.len * 0.5 && reachable;
        if (defend) b.mode = "chase";
        else if (((player.diet === "carnivore" && b.calm <= 0) || b.provoked > 0) && d < 28 + len) b.mode = "flee";
        else if (b.mode !== "wander" && d > 70) b.mode = "wander";
      }
    } else if (b.mode !== "wander") b.mode = "wander";

    if (b.mode !== prevMode && d < 160) {
      if (b.mode === "chase") emitCall(b, "threat", ev);
      else if (b.mode === "flee") emitCall(b, "alert", ev);
    } else if (b.mode === "wander" && rand() < dt / 50) emitCall(b, "neutral", ev);

    let target = b.heading;
    let spd = 0;
    const walk = (fly ? b.spec.fly! * 0.55 : b.spec.speed) * (0.6 + 0.4 * b.growth);
    const run = (fly ? b.spec.fly! : b.spec.sprint) * (0.6 + 0.4 * b.growth) * 0.85;

    if (b.mode === "chase") {
      target = Math.atan2(dx, dz);
      spd = d > reach ? run : 0;
      if (d <= reach && closeY && b.attackCd <= 0) {
        b.attackCd = 1.5;
        b.attackAnim = 1;
        ev.hitPlayer(attackDamage(b.spec, b.growth) * 0.6, b);
      }
    } else if (b.mode === "flee") {
      target = b.scared > 0 ? Math.atan2(b.x - b.fx, b.z - b.fz) : Math.atan2(-dx, -dz);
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
    b.swimming = !fly && h0 < -len * 0.15;
    if (b.swimming) spd *= aquatic(b.spec) ? 1 : 0.5;
    b.speed += (spd - b.speed) * Math.min(1, dt * 4);

    const nx = b.x + Math.sin(b.heading) * b.speed * dt;
    const nz = b.z + Math.cos(b.heading) * b.speed * dt;
    if (canStand(b.spec, len, nx, nz)) { b.x = nx; b.z = nz; }
    else { b.heading += Math.PI * (0.5 + rand() * 0.5); b.tx = b.x; b.tz = b.z; b.timer = 0; }

    if (fly) {
      const floor = floorAt(b.x, b.z);
      let want = b.cruise;
      if (b.mode === "chase") want = Math.max(1, py - floor + 0.5);
      else if (b.mode === "flee") want = b.cruise + 25;
      b.alt += (want - b.alt) * Math.min(1, dt * 0.9);
      b.alt = Math.max(1, b.alt);
      b.y = floor + b.alt;
    } else {
      const h = heightAt(b.x, b.z);
      b.y = Math.max(h, -len * 0.12);
    }
  }
}

export function hitBot(b: Bot, dmg: number) {
  if (b.mode === "dead") return false;
  b.hp -= dmg;
  b.provoked = 12;
  b.calm = 0;
  b.scared = 0;
  if (b.hp <= 0) {
    b.hp = 0;
    b.mode = "dead";
    b.deadTime = 0;
    b.meat = Math.round(bodyLength(b.spec, b.growth) * 25);
    return true;
  }
  return false;
}

export type Call = { kind: CallKind; x: number; z: number; len: number; speciesId: string; diet: "herbivore" | "carnivore" };

/**
 * Wild dinosaurs react to a call heard nearby:
 * - Ameaça: smaller animals run away; equal or bigger ones accept the challenge.
 * - Alerta: herbivores nearby run from the caller's area.
 * - Amizade: same species (or any herbivore, from a herbivore) trusts the caller for a while.
 * - Neutro: same species answer.
 * Some of them answer with their own call. Returns how many bots reacted.
 */
export function reactToCall(bots: Bot[], c: Call) {
  const R = callRadius(c.len);
  let reacted = 0;
  let replies = 0;
  const reply = (b: Bot, k: CallKind) => {
    if (replies >= 3 || b.pendingCall) return;
    b.pendingCall = k;
    b.callDelay = 0.6 + rand() * 1.2;
    replies++;
  };
  for (const b of bots) {
    if (b.mode === "dead") continue;
    const d = Math.hypot(b.x - c.x, b.z - c.z);
    if (d > R || d < 0.01) continue;
    const blen = bodyLength(b.spec, b.growth);
    const same = b.spec.id === c.speciesId;
    const herb = b.spec.diet === "herbivore";
    switch (c.kind) {
      case "threat":
        reacted++;
        b.calm = 0;
        if (blen < c.len * 0.8) {
          b.scared = 8 + rand() * 4; b.fx = c.x; b.fz = c.z;
          if (herb) reply(b, "alert");
        } else {
          b.provoked = Math.max(b.provoked, 8);
          reply(b, "threat");
        }
        break;
      case "alert":
        if (herb) {
          reacted++;
          b.scared = 5 + rand() * 3; b.fx = c.x; b.fz = c.z;
          reply(b, "alert");
        }
        break;
      case "friendly":
        if (same || (herb && c.diet === "herbivore")) {
          reacted++;
          b.calm = 30; b.provoked = 0; b.scared = 0;
          if (b.mode === "flee" || b.mode === "chase") b.mode = "wander";
          if (same) reply(b, "friendly");
        }
        break;
      case "neutral":
        if (same) { reacted++; reply(b, "neutral"); }
        break;
    }
  }
  return reacted;
}
