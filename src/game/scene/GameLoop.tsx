// The one stepper: input → actions → player → survival → bots → camera → HUD.
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { rt } from "../runtime";
import { useHud } from "../store";
import { audio } from "../audio/engine";
import { callDuration } from "../audio/voices";
import { aquatic, hitBot, reactToCall, stepBots } from "../sim/bots";
import { CALL_COOLDOWN, type CallKind } from "../sim/calls";
import { soundscape } from "../sim/soundscape";
import { attackDamage, bodyLength, maxHealth, stageName } from "../sim/growth";
import { canSprint, damage, drink, eat, stepVitals } from "../sim/survival";
import { BIOME_NAMES, COLLIDE_R, WORLD_HALF, biomeAt, heightAt } from "../sim/world";

const TURN = 7;
const ACCEL = 5;
const CAM_DAMP = 6;
const tmp = new THREE.Vector3();
const look = new THREE.Vector3();
const near: import("../sim/world").Prop[] = [];

export function GameLoop() {
  const camera = useThree((s) => s.camera);
  const hudAcc = useRef(0);
  const ambAcc = useRef(0);
  const frames = useRef(0);
  const lookAt = useRef(new THREE.Vector3());

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const r = rt();
    const p = r.player;
    const spec = r.spec;
    const len = bodyLength(spec, r.vitals.growth);
    const reach = len * 0.5 + 2.5;
    const hud = useHud.getState();

    // ---------- input ----------
    const k = r.input.keys;
    let fwd = r.input.jy, strafe = r.input.jx;
    if (k.has("KeyW") || k.has("ArrowUp")) fwd += 1;
    if (k.has("KeyS") || k.has("ArrowDown")) fwd -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) strafe += 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) strafe -= 1;
    const mag = Math.min(1, Math.hypot(fwd, strafe));
    const wantsSprint = r.input.sprintHeld || k.has("ShiftLeft") || k.has("ShiftRight");

    // ---------- helpers ----------
    const nearestBush = () => {
      let best = Infinity;
      for (const b of r.grid.near(p.x, p.z, near)) {
        if (b.kind !== "bush" && b.kind !== "fern") continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z);
        if (d < best) best = d;
      }
      return best;
    };
    const nearestCarcass = () => {
      let best = null as null | (typeof r.bots)[number];
      let bd = Infinity;
      for (const b of r.bots) {
        if (b.mode !== "dead" || b.meat <= 0) continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z) - bodyLength(b.spec, b.growth) * 0.4;
        if (d < bd) { bd = d; best = b; }
      }
      return { bot: best, d: bd };
    };
    const nearestPrey = () => {
      let best = null as null | (typeof r.bots)[number];
      let bd = Infinity;
      for (const b of r.bots) {
        if (b.mode === "dead") continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z) - bodyLength(b.spec, b.growth) * 0.4;
        if (d < bd) { bd = d; best = b; }
      }
      return { bot: best, d: bd };
    };
    const nearestRemote = () => {
      let best: string | null = null;
      let bd = Infinity;
      for (const [id, s] of r.remotes) {
        if (s.m === 4) continue;
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (d < bd) { bd = d; best = id; }
      }
      return { id: best, d: bd };
    };
    const waterNear = () => {
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      for (const dd of [0, len * 0.4, len * 0.7 + 1]) {
        if (heightAt(p.x + fx * dd, p.z + fz * dd) < -0.2) return true;
      }
      return false;
    };

    // ---------- actions ----------
    r.actionCd -= dt;
    r.callCd -= dt;
    while (r.actions.length && p.alive) {
      const a = r.actions.shift()!;
      if (a.startsWith("call:")) {
        if (r.callCd > 0) continue;
        const kind = a.slice(5) as CallKind;
        r.callCd = CALL_COOLDOWN;
        if (p.sleeping) p.sleeping = false;
        p.roarAnim = 1;
        audio.playCall(kind, spec, len, null);
        reactToCall(r.bots, { kind, x: p.x, z: p.z, len, speciesId: spec.id, diet: spec.diet });
        r.sendCall?.(kind);
        hud.set({ myCall: { kind, id: Date.now() } });
        continue;
      }
      if (a === "sleep") {
        if (!p.swimming) {
          p.sleeping = !p.sleeping;
          hud.push(p.sleeping ? "Você está dormindo… (energia e vida recuperam)" : "Você acordou.");
        }
        continue;
      }
      if (p.sleeping) { p.sleeping = false; }
      if (r.actionCd > 0) continue;
      if (a === "drink") {
        if (waterNear()) { r.vitals = drink(r.vitals); p.attackAnim = 0.6; r.actionCd = 0.5; }
        else hud.push("Não há água por perto.");
      } else if (a === "eat") {
        if (spec.diet === "herbivore") {
          if (nearestBush() < reach + 1) { r.vitals = eat(r.vitals); p.attackAnim = 0.6; r.actionCd = 0.5; }
          else hud.push("Procure arbustos ou samambaias para comer.");
        } else {
          const c = nearestCarcass();
          if (c.bot && c.d < reach) {
            const bite = Math.min(c.bot.meat, 10);
            c.bot.meat -= bite;
            r.vitals = eat(r.vitals, 12);
            p.attackAnim = 0.6; r.actionCd = 0.5;
          } else hud.push("Abata uma presa para comer carne.");
        }
      } else if (a === "attack") {
        const dmg = attackDamage(spec, r.vitals.growth);
        const prey = nearestPrey();
        const rem = nearestRemote();
        p.attackAnim = 1; r.actionCd = 0.8;
        if (prey.bot && prey.d < reach && (!rem.id || prey.d <= rem.d)) {
          if (hitBot(prey.bot, dmg)) hud.push(`Você abateu um ${prey.bot.spec.name}!`);
        } else if (rem.id && rem.d < reach + 1) {
          r.sendHit?.(rem.id, dmg);
        }
      }
    }

    // ---------- movement ----------
    const yaw = r.input.camYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let mx = fx * fwd + rx * strafe, mz = fz * fwd + rz * strafe;
    const ml = Math.hypot(mx, mz);
    if (ml > 0) { mx /= ml; mz /= ml; }
    const moving = p.alive && !p.sleeping && mag > 0.1;
    const sprinting = moving && wantsSprint && canSprint(r.vitals);
    p.sprinting = sprinting;
    const g = r.vitals.growth;
    const sizeMul = 0.7 + 0.3 * g;
    let target = 0;
    if (moving) {
      target = (sprinting ? spec.sprint : spec.speed) * sizeMul * mag;
      if (p.swimming) target *= spec.swim * 0.6;
      let dh = Math.atan2(mx, mz) - p.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      p.heading += dh * Math.min(1, dt * TURN);
    }
    p.speed += (target - p.speed) * Math.min(1, dt * ACCEL);
    if (p.alive) {
      let nx = p.x + Math.sin(p.heading) * p.speed * dt;
      let nz = p.z + Math.cos(p.heading) * p.speed * dt;
      for (const pr of r.grid.near(nx, nz, near)) {
        const cr = COLLIDE_R[pr.kind];
        if (!cr) continue;
        const rad = cr * pr.s + Math.min(len, 12) * 0.12; // capped so giant sauropods can still pass between trees
        const dx = nx - pr.x, dz = nz - pr.z;
        const d = Math.hypot(dx, dz);
        if (d < rad && d > 0.001) { nx = pr.x + (dx / d) * rad; nz = pr.z + (dz / d) * rad; }
      }
      const lim = WORLD_HALF - 15;
      p.x = Math.max(-lim, Math.min(lim, nx));
      p.z = Math.max(-lim, Math.min(lim, nz));
    }
    const ground = heightAt(p.x, p.z);
    const floatDepth = spec.length * sizeMulLen(g) * 0.12;
    p.swimming = ground < -floatDepth;
    if (p.swimming && p.sleeping) p.sleeping = false;
    const ty = Math.max(ground, -floatDepth);
    p.y += (ty - p.y) * Math.min(1, dt * 10);
    p.attackAnim = Math.max(0, p.attackAnim - dt * 2.2);
    p.roarAnim = Math.max(0, p.roarAnim - dt / 1.3);

    // ---------- survival ----------
    if (p.alive) {
      const prevGrowth = r.vitals.growth;
      r.vitals = stepVitals(r.vitals, dt, { moving, sprinting, sleeping: p.sleeping });
      if (r.vitals.growth !== prevGrowth) {
        const newMax = maxHealth(spec, r.vitals.growth);
        if (newMax !== r.vitals.maxHealth) {
          r.vitals = { ...r.vitals, health: r.vitals.health + (newMax - r.vitals.maxHealth), maxHealth: newMax };
        }
        if (stageName(prevGrowth) !== stageName(r.vitals.growth)) hud.push(`Você cresceu! Agora é ${stageName(r.vitals.growth)}.`);
      }
      if (r.vitals.health <= 0) {
        p.alive = false;
        p.sleeping = false;
        const reason = r.vitals.hunger <= 0 ? "Você morreu de fome." : r.vitals.thirst <= 0 ? "Você morreu de sede." : "Você foi abatido.";
        useHud.getState().set({ dead: true, deathReason: reason });
      }
    }

    // ---------- bots ----------
    stepBots(r.bots, dt, { x: p.x, z: p.z, len, diet: spec.diet, alive: p.alive }, {
      hitPlayer: (dmg, bot) => {
        if (!p.alive) return;
        r.vitals = damage(r.vitals, dmg);
        r.hurt = 1;
        if (p.sleeping) { p.sleeping = false; hud.push("Você foi acordado por um ataque!"); }
        if (Math.random() < 0.25) hud.push(`Um ${bot.spec.name} está te atacando!`);
      },
      call: (bot, kind) => {
        const bl = bodyLength(bot.spec, bot.growth);
        bot.roarAnim = Math.min(1, callDuration(kind, bl) / 1.3 + 0.2);
        audio.playCall(kind, bot.spec, bl, { x: bot.x, y: bot.y + bl * 0.3, z: bot.z }, Math.hypot(bot.x - p.x, bot.z - p.z));
      },
    });
    r.hurt = Math.max(0, r.hurt - dt * 2);

    // ---------- camera ----------
    const dist = (2.6 + len * 1.7) * r.input.camZoom;
    const pitch = r.input.camPitch;
    const headY = p.y + len * 0.28 + 0.3;
    tmp.set(
      p.x - fx * Math.cos(pitch) * dist,
      headY + Math.sin(pitch) * dist,
      p.z - fz * Math.cos(pitch) * dist,
    );
    const minY = Math.max(heightAt(tmp.x, tmp.z), 0) + 1.2;
    if (tmp.y < minY) tmp.y = minY;
    const t = 1 - Math.exp(-CAM_DAMP * dt);
    camera.position.lerp(tmp, frames.current < 2 ? 1 : t);
    look.set(p.x, headY, p.z);
    lookAt.current.lerp(look, frames.current < 2 ? 1 : 1 - Math.exp(-10 * dt));
    camera.lookAt(lookAt.current);

    // ---------- audio ----------
    audio.setListener(p.x, headY, p.z, yaw);
    ambAcc.current += dt;
    if (ambAcc.current > 0.5) {
      audio.updateAmbience(soundscape(p.x, p.z, p.swimming), p.sleeping, ambAcc.current);
      ambAcc.current = 0;
    }

    // ---------- HUD (throttled) ----------
    hudAcc.current += dt;
    if (hudAcc.current > 0.15) {
      hudAcc.current = 0;
      const v = r.vitals;
      const prey = nearestPrey(), rem = nearestRemote();
      const canAttack = (!!prey.bot && prey.d < reach) || (!!rem.id && rem.d < reach + 1);
      const canEat = spec.diet === "herbivore" ? nearestBush() < reach + 1 : (() => { const c = nearestCarcass(); return !!c.bot && c.d < reach; })();
      hud.set({
        health: v.health, maxHealth: v.maxHealth, hunger: v.hunger, thirst: v.thirst, energy: v.energy, growth: v.growth,
        biome: BIOME_NAMES[biomeAt(p.x, p.z)], callReady: r.callCd <= 0, canAttack, canEat, canDrink: waterNear(), sleeping: p.sleeping,
        eatLabel: spec.diet === "herbivore" ? "Comer" : "Comer carne",
      });
    }

    frames.current++;
    if (frames.current === 3) document.getElementById("game-root")?.setAttribute("data-scene-ready", "true");
    void aquatic;
  });
  return null;
}

function sizeMulLen(g: number) {
  return 0.3 + 0.7 * g;
}
