// Survival rules — plain TS, no React or three.js.
import { clamp01 } from "./growth";

export const HUNGER_DRAIN = 100 / 600; // per second → full to empty in 10 min
export const THIRST_DRAIN = 100 / 480; // per second → full to empty in 8 min
export const SPRINT_ENERGY_DRAIN = 12; // per second while sprinting
export const ENERGY_REGEN_MOVING = 3; // per second while walking
export const ENERGY_REGEN_IDLE = 6;
export const ENERGY_REGEN_SLEEP = 16;
export const STARVE_DAMAGE = 0.02; // fraction of max health per second when hunger or thirst is empty
export const HEAL_RATE = 0.004; // fraction of max hp per second when fed
export const SLEEP_HEAL_RATE = 0.015;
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
};

export type Activity = { moving: boolean; sprinting: boolean; sleeping: boolean };

export function freshVitals(maxHealth: number, growth: number): Vitals {
  return { health: maxHealth, maxHealth, hunger: 80, thirst: 80, energy: 100, growth };
}

export function stepVitals(v: Vitals, dt: number, a: Activity): Vitals {
  const sleeping = a.sleeping;
  const drainMul = sleeping ? 0.5 : 1;
  const hunger = Math.max(0, v.hunger - HUNGER_DRAIN * drainMul * dt);
  const thirst = Math.max(0, v.thirst - THIRST_DRAIN * drainMul * dt);

  let energy = v.energy;
  if (a.sprinting && a.moving && !sleeping) energy -= SPRINT_ENERGY_DRAIN * dt;
  else if (sleeping) energy += ENERGY_REGEN_SLEEP * dt;
  else if (a.moving) energy += ENERGY_REGEN_MOVING * dt;
  else energy += ENERGY_REGEN_IDLE * dt;
  energy = Math.min(100, Math.max(0, energy));

  let health = v.health;
  if (hunger <= 0 || thirst <= 0) health -= v.maxHealth * STARVE_DAMAGE * dt;
  else if (hunger > 50 && thirst > 50) health += v.maxHealth * (sleeping ? SLEEP_HEAL_RATE : HEAL_RATE) * dt;
  health = Math.min(v.maxHealth, Math.max(0, health));

  const fed = hunger > GROWTH_MIN_FOOD && thirst > GROWTH_MIN_FOOD;
  const growth = fed ? clamp01(v.growth + dt / GROWTH_TIME) : v.growth;

  return { ...v, hunger, thirst, energy, health, growth };
}

export function canSprint(v: Vitals) {
  return v.energy > 1;
}

export function eat(v: Vitals, amount = EAT_AMOUNT): Vitals {
  return { ...v, hunger: Math.min(100, v.hunger + amount) };
}

export function drink(v: Vitals, amount = DRINK_AMOUNT): Vitals {
  return { ...v, thirst: Math.min(100, v.thirst + amount) };
}

export function damage(v: Vitals, amount: number): Vitals {
  return { ...v, health: Math.max(0, v.health - amount) };
}
