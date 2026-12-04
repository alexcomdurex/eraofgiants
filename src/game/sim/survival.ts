// Survival rules — plain TS, no React or three.js.
import { clamp01 } from "./growth";

export const HUNGER_DRAIN = 100 / 600; // per second → full to empty in 10 min
export const THIRST_DRAIN = 100 / 480; // per second → full to empty in 8 min
export const SPRINT_ENERGY_DRAIN = 12; // per second while sprinting
export const ENERGY_REGEN_MOVING = 3; // per second while walking
export const ENERGY_REGEN_IDLE = 6;
export const ENERGY_REGEN_SLEEP = 16;
export const FLY_ENERGY_DRAIN = 3; // per second just staying in the air
export const CLIMB_ENERGY_DRAIN = 7; // extra per second while climbing
export const FLY_BOOST_DRAIN = 6; // extra per second while speeding up in the air
export const SWIM_ENERGY_DRAIN = 5; // land animals, per second while swimming
export const SWIM_IDLE_DRAIN = 1; // land animals treading water
export const AQUATIC_SWIM_DRAIN = 1; // good swimmers (spinosaurids, crocodiles) while swimming
export const STARVE_DAMAGE = 0.02; // fraction of max health per second when hunger or thirst is empty
export const HEAL_RATE = 0.004; // fraction of max hp per second when fed
export const SLEEP_HEAL_RATE = 0.015;
export const REGEN_DELAY = 8; // seconds without healing after taking damage
export const GROWTH_TIME = 1200; // seconds of well-fed life from hatchling to adult
export const GROWTH_MIN_FOOD = 30; // hunger and thirst must be above this to grow
export const EAT_AMOUNT = 12;
export const DRINK_AMOUNT = 15;

export type Vitals = {
  health: number;
  maxHealth: number;
  hunger: number; // 0..100
  thirst: number; // 0..100
  energy: number; // 0..100
  growth: number; // 0..1
  regenDelay: number; // seconds left before health regenerates again
};

export type Activity = {
  moving: boolean;
  sprinting: boolean; // on land: running; in the air: speed boost
  sleeping: boolean;
  flying?: boolean;
  climbing?: boolean;
  swimming?: boolean;
  aquatic?: boolean; // strong swimmer
};

export function freshVitals(maxHealth: number, growth: number): Vitals {
  return { health: maxHealth, maxHealth, hunger: 80, thirst: 80, energy: 100, growth, regenDelay: 0 };
}

export function energyRate(a: Activity): number {
  if (a.sleeping) return ENERGY_REGEN_SLEEP;
  if (a.flying) return -(FLY_ENERGY_DRAIN + (a.climbing ? CLIMB_ENERGY_DRAIN : 0) + (a.sprinting ? FLY_BOOST_DRAIN : 0));
  if (a.swimming) {
    let r = a.aquatic ? (a.moving ? -AQUATIC_SWIM_DRAIN : ENERGY_REGEN_MOVING) : a.moving ? -SWIM_ENERGY_DRAIN : -SWIM_IDLE_DRAIN;
    if (a.sprinting && a.moving) r -= SPRINT_ENERGY_DRAIN;
    return r;
  }
  if (a.sprinting && a.moving) return -SPRINT_ENERGY_DRAIN;
  return a.moving ? ENERGY_REGEN_MOVING : ENERGY_REGEN_IDLE;
}

export function stepVitals(v: Vitals, dt: number, a: Activity): Vitals {
  const sleeping = a.sleeping;
  const drainMul = sleeping ? 0.5 : 1;
  const hunger = Math.max(0, v.hunger - HUNGER_DRAIN * drainMul * dt);
  const thirst = Math.max(0, v.thirst - THIRST_DRAIN * drainMul * dt);
  const energy = Math.min(100, Math.max(0, v.energy + energyRate(a) * dt));
  const regenDelay = Math.max(0, (v.regenDelay ?? 0) - dt);

  let health = v.health;
  if (health <= 0) health = 0; // dead stays dead: never heal back from zero
  else if (hunger <= 0 || thirst <= 0) health -= v.maxHealth * STARVE_DAMAGE * dt;
  else if (hunger > 50 && thirst > 50 && regenDelay <= 0) health += v.maxHealth * (sleeping ? SLEEP_HEAL_RATE : HEAL_RATE) * dt;
  health = Math.min(v.maxHealth, Math.max(0, health));

  const fed = hunger > GROWTH_MIN_FOOD && thirst > GROWTH_MIN_FOOD;
  const growth = fed && health > 0 ? clamp01(v.growth + dt / GROWTH_TIME) : v.growth;

  return { ...v, hunger, thirst, energy, health, growth, regenDelay };
}

export function isDead(v: Vitals) {
  return !(v.health > 0); // also catches NaN
}

export function canSprint(v: Vitals) {
  return v.energy > 1;
}

export function spendEnergy(v: Vitals, amount: number): Vitals {
  return { ...v, energy: Math.max(0, v.energy - amount) };
}

export function eat(v: Vitals, amount = EAT_AMOUNT): Vitals {
  return { ...v, hunger: Math.min(100, v.hunger + amount) };
}

export function drink(v: Vitals, amount = DRINK_AMOUNT): Vitals {
  return { ...v, thirst: Math.min(100, v.thirst + amount) };
}

export function damage(v: Vitals, amount: number): Vitals {
  if (!(amount > 0)) return v;
  return { ...v, health: Math.max(0, v.health - amount), regenDelay: REGEN_DELAY };
}

export const DROWN_DAMAGE = 0.06; // fraction of max health per second while sunk underwater
export const RESURFACE_ENERGY = 15; // energy needed to swim back up after sinking

/** Sinking rule: start when energy runs out in deep water, stop once rested enough or out of the water. */
export function nextSinking(sinking: boolean, swimming: boolean, energy: number): boolean {
  if (!swimming) return false;
  if (energy <= 0) return true;
  return sinking && energy < RESURFACE_ENERGY;
}
