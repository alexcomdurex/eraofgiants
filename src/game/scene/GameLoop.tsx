// The one stepper: input → actions → player (walk / swim / fly) → survival → bots → death → camera → HUD.
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { rt } from "../runtime";
import { useHud } from "../store";
import { audio } from "../audio/engine";
import { callDuration } from "../audio/voices";
import { aquatic, hitBot, reactToCall, stepBots } from "../sim/bots";
import { CRITTER_INFO, canHuntCritters, catchCritter, nearestCritter, stepCritters } from "../sim/critters";
import { CALL_COOLDOWN, type CallKind } from "../sim/calls";
import { MAX_ALTITUDE, TAKEOFF_COST, TAKEOFF_TIME, airSpeed, canTakeOff, verticalSpeed } from "../sim/flight";
import { clockLabel, timeOfDay } from "../sim/daynight";
import { soundscape } from "../sim/soundscape";
import { attackDamage, bodyLength, maxHealth, stageName } from "../sim/growth";
import { canSprint, damage, DROWN_DAMAGE, nextSinking, drink, eat, isDead, spendEnergy, stepVitals } from "../sim/survival";
import { floodLevel, rainIntensity, rainsIn, weatherLabel } from "../sim/weather";
import { weatherNow } from "./World";
import { BIOME_NAMES, COLLIDE_R, WORLD_HALF, biomeAt, heightAt, inRiver } from "../sim/world";
const DIVE_SPEED = 3; // m/s up or down while diving

const TURN = 7;
const AIR_TURN = 2.6;
const ACCEL = 5;
const CAM_DAMP = 6;
const TREE_HEIGHT = 12; // flyers above this clear ordinary trees
const SEQUOIA_HEIGHT = 46;
const tmp = new THREE.Vector3();
const look = new THREE.Vector3();
const near: import("../sim/world").Prop[] = [];

let waterY = 0; // sea/lake surface, raised by floods
const floorAt = (x: number, z: number) => Math.max(heightAt(x, z), waterY);

export function GameLoop() {
  const camera = useThree((s) => s.camera);
  const hudAcc = useRef(0);
  const ambAcc = useRef(0);
  const frames = useRef(0);
  const lookAt = useRef(new THREE.Vector3());

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const r = rt();
    const now = Date.now();
    waterY = floodLevel(now);
    const p = r.player;
    const spec = r.spec;
    const len = bodyLength(spec, r.vitals.growth);
    const reach = len * 0.5 + 2.5;
    const hud = useHud.getState();
    const canFlySpec = !!spec.fly;
    const hunter = canHuntCritters(spec.diet, len); // small predators can catch insects, birds and lizards

    // ---------- input ----------
    const k = r.input.keys;
    let fwd = r.input.jy, strafe = r.input.jx;
    if (k.has("KeyW") || k.has("ArrowUp")) fwd += 1;
    if (k.has("KeyS") || k.has("ArrowDown")) fwd -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) strafe += 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) strafe -= 1;
    const mag = Math.min(1, Math.hypot(fwd, strafe));
    const wantsSprint = r.input.sprintHeld || k.has("ShiftLeft") || k.has("ShiftRight");
    const flyUp = r.input.flyUp || k.has("KeyR");
    const flyDown = r.input.flyDown || k.has("KeyC");

    // ---------- helpers ----------
    const altitude = () => p.y - floorAt(p.x, p.z);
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
        const d = Math.hypot(b.x - p.x, b.z - p.z, (b.y - p.y) * 0.5) - bodyLength(b.spec, b.growth) * 0.4;
        if (d < bd) { bd = d; best = b; }
      }
      return { bot: best, d: bd };
    };
    const nearestPrey = () => {
      let best = null as null | (typeof r.bots)[number];
      let bd = Infinity;
      for (const b of r.bots) {
        if (b.mode === "dead") continue;
        const bl = bodyLength(b.spec, b.growth);
        // vertical gap counts: you can't bite a flyer high above you (or a walker far below)
        const vy = Math.max(0, Math.abs(b.y + bl * 0.15 - (p.y + len * 0.15)) - (bl + len) * 0.25);
        const d = Math.hypot(b.x - p.x, b.z - p.z, vy) - bl * 0.4;
        if (d < bd) { bd = d; best = b; }
      }
      return { bot: best, d: bd };
    };
    const critterNear = () => nearestCritter(r.critters, p.x, p.y, p.z);
    const eatCritter = () => {
      const c = catchCritter(r.critters, p.x, p.y, p.z, reach);
      if (!c) return false;
      const info = CRITTER_INFO[c.kind];
      r.vitals = eat(r.vitals, info.food);
      p.attackAnim = 1; r.actionCd = 0.6;
      hud.push(`Você comeu ${info.article} ${info.name}!`);
      return true;
    };
    const nearestRemote = () => {
      let best: string | null = null;
      let bd = Infinity;
      for (const [id, s] of r.remotes) {
        if (s.m === 4) continue;
        const d = Math.hypot(s.x - p.x, s.z - p.z, Math.max(0, Math.abs(s.y - p.y) - len * 0.3));
        if (d < bd) { bd = d; best = id; }
      }
      return { id: best, d: bd };
    };
    const waterNear = () => {
      if (p.flying && altitude() > 2.5) return false;
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      for (const dd of [0, len * 0.4, len * 0.7 + 1]) {
        if (heightAt(p.x + fx * dd, p.z + fz * dd) < waterY - 0.2) return true;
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
      if (a === "fly") {
        if (!canFlySpec) continue;
        if (p.flying) {
          p.landing = !p.landing;
          if (p.landing) hud.push("Pousando…");
        } else if (!canTakeOff(r.vitals.energy)) {
          hud.push("Energia baixa demais para voar.");
        } else {
          p.flying = true; p.landing = false; p.sleeping = false; p.swimming = false;
          p.takeoff = TAKEOFF_TIME; p.vy = 4;
          p.speed = Math.max(p.speed, spec.fly! * 0.35);
          r.vitals = spendEnergy(r.vitals, TAKEOFF_COST);
          hud.push("Você decolou! Voar gasta energia.");
        }
        continue;
      }
      if (a === "sleep") {
        if (p.flying) hud.push("Pouse para dormir.");
        else if (!p.swimming) {
          p.sleeping = !p.sleeping;
          hud.push(p.sleeping ? "Você está dormindo… (energia e vida recuperam)" : "Você acordou.");
        }
        continue;
      }
      if (p.sleeping) { p.sleeping = false; }
      if (r.actionCd > 0) continue;
      if (a === "drink") {
        if (waterNear()) { r.vitals = drink(r.vitals); p.attackAnim = 0.6; r.actionCd = 0.5; }
        else hud.push(p.flying ? "Voe rente à água para beber." : "Não há água por perto.");
      } else if (a === "eat") {
        if (p.flying && altitude() > 2) hud.push("Pouse para comer.");
        else if (spec.diet === "herbivore") {
          if (nearestBush() < reach + 1) { r.vitals = eat(r.vitals); p.attackAnim = 0.6; r.actionCd = 0.5; }
          else hud.push("Procure arbustos ou samambaias para comer.");
        } else {
          const c = nearestCarcass();
          if (c.bot && c.d < reach) {
            const bite = Math.min(c.bot.meat, 10);
            c.bot.meat -= bite;
            r.vitals = eat(r.vitals, 12);
            p.attackAnim = 0.6; r.actionCd = 0.5;
          } else if (hunter && eatCritter()) {
            // caught a small animal
          } else if (!hunter && critterNear().d < reach) hud.push("Você é grande demais para caçar bichos tão pequenos.");
          else hud.push(hunter ? "Abata uma presa ou cace lagartos, aves e insetos." : "Abata uma presa para comer carne.");
        }
      } else if (a === "attack") {
        const dmg = attackDamage(spec, r.vitals.growth);
        const prey = nearestPrey();
        const rem = nearestRemote();
        const crit = hunter ? critterNear() : null;
        p.attackAnim = 1; r.actionCd = 0.8;
        if (crit && crit.d < reach && crit.d <= prey.d && (!rem.id || crit.d <= rem.d)) {
          eatCritter();
        } else if (prey.bot && prey.d < reach && (!rem.id || prey.d <= rem.d)) {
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
    const g = r.vitals.growth;
    const sizeMul = 0.7 + 0.3 * g;
    const steering = p.alive && mag > 0.1;
    let moving = false, sprinting = false, climbing = false;

    if (p.flying && p.alive) {
      // ----- flight -----
      sprinting = wantsSprint && canSprint(r.vitals) && !p.landing;
      moving = true;
      const target = airSpeed(spec.fly! * sizeMul, steering ? mag : 0, sprinting, r.vitals.energy) * (p.landing ? 0.6 : 1);
      if (steering) {
        let dh = Math.atan2(mx, mz) - p.heading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        p.heading += dh * Math.min(1, dt * AIR_TURN);
      }
      p.speed += (target - p.speed) * Math.min(1, dt * ACCEL * 0.5);
      p.takeoff = Math.max(0, p.takeoff - dt);
      const wantVy = verticalSpeed({ up: flyUp, down: flyDown, landing: p.landing, takeoff: p.takeoff, energy: r.vitals.energy });
      climbing = wantVy > 0;
      p.vy += (wantVy - p.vy) * Math.min(1, dt * 3);
      p.y += p.vy * dt;
    } else {
      // ----- walking / swimming -----
      moving = steering && !p.sleeping;
      sprinting = moving && wantsSprint && canSprint(r.vitals);
      let target = 0;
      if (moving) {
        target = (sprinting ? spec.sprint : spec.speed) * sizeMul * mag;
        if (p.swimming) {
          target *= spec.swim * 0.6;
          if (r.vitals.energy <= 0) target *= 0.5; // exhausted swimmers paddle slowly
        }
        let dh = Math.atan2(mx, mz) - p.heading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        p.heading += dh * Math.min(1, dt * TURN);
      }
      p.speed += (target - p.speed) * Math.min(1, dt * ACCEL);
    }
    p.sprinting = sprinting;

    if (p.alive) {
      let nx = p.x + Math.sin(p.heading) * p.speed * dt;
      let nz = p.z + Math.cos(p.heading) * p.speed * dt;
      const alt = p.flying ? p.y - floorAt(nx, nz) : 0;
      for (const pr of r.grid.near(nx, nz, near)) {
        const cr = COLLIDE_R[pr.kind];
        if (!cr) continue;
        if (p.flying && alt > (pr.kind === "sequoia" ? SEQUOIA_HEIGHT : TREE_HEIGHT) * pr.s) continue;
        const rad = cr * pr.s + Math.min(len, 12) * 0.12; // capped so giant sauropods can still pass between trees
        const dx = nx - pr.x, dz = nz - pr.z;
        const d = Math.hypot(dx, dz);
        if (d < rad && d > 0.001) { nx = pr.x + (dx / d) * rad; nz = pr.z + (dz / d) * rad; }
      }
      const lim = WORLD_HALF - 15;
      p.x = Math.max(-lim, Math.min(lim, nx));
      p.z = Math.max(-lim, Math.min(lim, nz));
    }

    if (p.flying) {
      const floor = floorAt(p.x, p.z);
      if (p.y > floor + MAX_ALTITUDE) { p.y = floor + MAX_ALTITUDE; p.vy = Math.min(0, p.vy); }
      if (p.y <= floor + 0.05 && p.takeoff <= 0) {
        p.flying = false; p.landing = false; p.vy = 0; p.y = floor;
        p.speed = Math.min(p.speed, spec.speed);
        if (p.alive) hud.push(heightAt(p.x, p.z) < waterY - 0.3 ? "Você pousou na água." : "Você pousou.");
      } else if (p.y < floor) {
        p.y = floor; p.vy = Math.max(0, p.vy);
      }
    }
    if (!p.flying) {
      const ground = heightAt(p.x, p.z) - waterY; // relative to the water surface
      const floatDepth = spec.length * sizeMulLen(g) * 0.12;
      p.swimming = ground < -floatDepth;
      if (p.swimming && p.sleeping) p.sleeping = false;
      const wasSinking = p.sinking;
      p.sinking = p.alive && !r.godMode && nextSinking(p.sinking, p.swimming, r.vitals.energy);
      if (p.sinking && !wasSinking) hud.push("Sem energia! Você está afundando.");
      if (!p.sinking && wasSinking && p.swimming && p.alive) hud.push("Você voltou à superfície.");
      if (p.sinking) {
        p.dive = 0;
        // slowly drop toward the bottom; drown once the head is under
        p.y += (ground + waterY - p.y) * Math.min(1, dt * 0.8);
        if (p.y < waterY - floatDepth * 2) r.vitals = { ...r.vitals, health: Math.max(0, r.vitals.health - r.vitals.maxHealth * DROWN_DAMAGE * dt), regenDelay: 3 };
      } else if (aquatic(spec) && p.swimming && p.alive) {
        // semi-aquatic animals dive at will (C / Mergulhar) and rise back (R / Subir); they hold their breath, no drowning
        p.dive = Math.max(0, Math.min(-floatDepth - ground, p.dive + ((flyDown ? 1 : 0) - (flyUp ? 1 : 0.35)) * DIVE_SPEED * dt));
        const ty = waterY - floatDepth - p.dive;
        p.y += (ty - p.y) * Math.min(1, dt * 6);
      } else {
        p.dive = 0;
        const ty = Math.max(ground, -floatDepth) + waterY;
        p.y += (ty - p.y) * Math.min(1, dt * (p.y < ty - 0.5 ? 2.5 : 10));
      }
    }
    p.attackAnim = Math.max(0, p.attackAnim - dt * 2.2);
    p.roarAnim = Math.max(0, p.roarAnim - dt / 1.3);

    // ---------- death (one place for every cause) ----------
    const checkDeath = () => {
      if (!p.alive) return;
      if (r.godMode) {
        if (r.vitals.health !== r.vitals.maxHealth) r.vitals = { ...r.vitals, health: r.vitals.maxHealth };
        return;
      }
      if (!isDead(r.vitals)) return;
      p.alive = false;
      p.sleeping = false;
      p.landing = false;
      p.flying = false; // falls to the ground
      r.vitals = { ...r.vitals, health: 0 };
      const reason = p.sinking ? "Você se afogou." : r.vitals.hunger <= 0 ? "Você morreu de fome." : r.vitals.thirst <= 0 ? "Você morreu de sede." : "Você foi abatido.";
      useHud.getState().set({ dead: true, deathReason: reason, health: 0 });
    };

    // ---------- survival ----------
    if (p.alive) {
      checkDeath(); // damage that arrived between frames (other players)
    }
    if (p.alive) {
      const prevGrowth = r.vitals.growth;
      r.vitals = stepVitals(r.vitals, dt, {
        moving, sprinting, sleeping: p.sleeping,
        flying: p.flying, climbing, swimming: p.swimming && !p.flying, aquatic: aquatic(spec),
      });
      if (r.vitals.growth !== prevGrowth) {
        const newMax = maxHealth(spec, r.vitals.growth);
        if (newMax !== r.vitals.maxHealth) {
          r.vitals = { ...r.vitals, health: r.vitals.health + (newMax - r.vitals.maxHealth), maxHealth: newMax };
        }
        if (stageName(prevGrowth) !== stageName(r.vitals.growth)) hud.push(`Você cresceu! Agora é ${stageName(r.vitals.growth)}.`);
      }
      checkDeath();
    }

    // ---------- bots ----------
    stepBots(r.bots, dt, { x: p.x, z: p.z, y: p.y, airborne: p.flying, len, diet: spec.diet, alive: p.alive }, {
      hitPlayer: (dmg, bot) => {
        if (!p.alive || r.godMode) return;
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
    checkDeath();
    r.hurt = Math.max(0, r.hurt - dt * 2);
    stepCritters(r.critters, dt, { x: p.x, y: p.y, z: p.z, len, sprinting: p.sprinting || (p.flying && p.speed > 6), alive: p.alive });

    // ---------- camera ----------
    const dist = (2.6 + len * 1.7) * r.input.camZoom * (p.flying ? 1.25 : 1);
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

    // ---------- weather ----------
    const localRain = rainsIn(biomeAt(p.x, p.z)) ? rainIntensity(now) : 0;
    weatherNow.rain += (localRain - weatherNow.rain) * Math.min(1, dt * 0.5);
    weatherNow.flood = waterY;

    // ---------- audio ----------
    audio.setListener(p.x, headY, p.z, yaw);
    ambAcc.current += dt;
    if (ambAcc.current > 0.5) {
      audio.updateAmbience(soundscape(p.x, p.z, p.swimming && !p.flying, p.flying ? altitude() : 0, weatherNow.rain), p.sleeping, ambAcc.current);
      ambAcc.current = 0;
    }

    // ---------- HUD (throttled) ----------
    hudAcc.current += dt;
    if (hudAcc.current > 0.15) {
      hudAcc.current = 0;
      const v = r.vitals;
      const prey = nearestPrey(), rem = nearestRemote();
      const crit = hunter ? critterNear() : null;
      const critInReach = !!crit?.critter && crit.d < reach;
      const canAttack = (!!prey.bot && prey.d < reach) || (!!rem.id && rem.d < reach + 1) || critInReach;
      const low = !p.flying || altitude() <= 2;
      const carcassNear = spec.diet === "carnivore" && (() => { const c = nearestCarcass(); return !!c.bot && c.d < reach; })();
      const canEat = low && (spec.diet === "herbivore" ? nearestBush() < reach + 1 : carcassNear || critInReach);
      hud.set({
        health: v.health, maxHealth: v.maxHealth, hunger: v.hunger, thirst: v.thirst, energy: v.energy, growth: v.growth,
        biome: `${inRiver(p.x, p.z) ? "Rio" : BIOME_NAMES[biomeAt(p.x, p.z)]} · ${clockLabel(timeOfDay(now))}${(() => { const w = weatherLabel(weatherNow.rain, waterY); return w ? ` · ${w}` : ""; })()}`,
        callReady: r.callCd <= 0, canAttack, canEat, canDrink: waterNear(), sleeping: p.sleeping,
        eatLabel: spec.diet === "herbivore" ? "Comer" : !carcassNear && critInReach && crit?.critter ? `Comer ${CRITTER_INFO[crit.critter.kind].label}` : "Comer carne",
        canDive: !p.flying && p.swimming && aquatic(spec), flying: p.flying, altitude: p.flying ? Math.round(altitude()) : 0,
      });
    }

    frames.current++;
    if (frames.current === 3) document.getElementById("game-root")?.setAttribute("data-scene-ready", "true");
  });
  return null;
}

function sizeMulLen(g: number) {
  return 0.3 + 0.7 * g;
}
