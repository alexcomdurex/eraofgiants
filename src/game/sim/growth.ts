import type { DinoSpec } from "../data/dinos";

// Growth goes 0 (hatchling) -> 1 (adult).
export const MIN_SCALE = 0.35;
export const MIN_LENGTH = 1.1; // meters — keeps the smallest hatchlings visible and playable

export function sizeScale(growth: number): number {
  return MIN_SCALE + (1 - MIN_SCALE) * clamp01(growth);
}

export function bodyLength(spec: DinoSpec, growth: number): number {
  return Math.max(MIN_LENGTH, spec.length * sizeScale(growth));
}

export function maxHealth(spec: DinoSpec, growth: number): number {
  return Math.round(spec.hp * (0.35 + 0.65 * clamp01(growth)));
}

export function attackDamage(spec: DinoSpec, growth: number): number {
  return spec.bite * (0.3 + 0.7 * clamp01(growth));
}

export function stageName(growth: number): string {
  if (growth >= 1) return "Adulto";
  if (growth >= 0.66) return "Subadulto";
  if (growth >= 0.33) return "Juvenil";
  return "Filhote";
}

export function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
