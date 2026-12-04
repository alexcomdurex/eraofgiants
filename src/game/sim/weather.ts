// Weather from the wall clock, so every player sees the same rain and floods. Plain TS.
export const WEATHER_SLOT_MS = 4 * 60 * 1000; // weather can change every 4 real minutes
export const RAIN_CHANCE = 0.35; // share of slots with rain
export const STORM_CHANCE = 0.1; // share of slots with a heavy storm (part of the rain)
export const FLOOD_MAX = 2.2; // metres the water rises after a full storm
export const FLOOD_DRAIN_SLOTS = 2; // slots it takes the flood to drain away

function slotHash(i: number) {
  let h = Math.imul(i ^ 0x5bd1e995, 2654435761);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
}

/** 0 dry, ~0.5 rain, 1 storm, for a given weather slot. */
export function slotRain(i: number): number {
  const r = slotHash(i);
  if (r < STORM_CHANCE) return 1;
  if (r < RAIN_CHANCE) return 0.35 + ((r - STORM_CHANCE) / (RAIN_CHANCE - STORM_CHANCE)) * 0.35;
  return 0;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Rain intensity 0..1 right now, fading in and out at slot edges. */
export function rainIntensity(nowMs: number): number {
  const s = nowMs / WEATHER_SLOT_MS, i = Math.floor(s), f = s - i;
  const cur = slotRain(i);
  const edge = 0.12; // share of a slot spent changing weather
  if (f < edge) return slotRain(i - 1) + (cur - slotRain(i - 1)) * smooth(0.5 + f / edge / 2);
  if (f > 1 - edge) return cur + (slotRain(i + 1) - cur) * smooth((f - (1 - edge)) / edge / 2);
  return cur;
}

/** Extra water height (m) from storms: rises through a storm, then drains slowly. */
export function floodLevel(nowMs: number): number {
  const s = nowMs / WEATHER_SLOT_MS, i = Math.floor(s), f = s - i;
  let level = 0;
  for (let k = 0; k <= FLOOD_DRAIN_SLOTS + 1; k++) {
    if (slotRain(i - k) < 1) continue;
    const since = k === 0 ? -1 + f : k - 1 + f; // <0 while the storm is still going
    const v = since < 0 ? FLOOD_MAX * smooth(f) : FLOOD_MAX * Math.max(0, 1 - since / FLOOD_DRAIN_SLOTS);
    level = Math.max(level, v);
  }
  return level;
}

export function weatherLabel(rain: number, flood: number): string {
  if (flood > 0.4) return "Inundação";
  if (rain > 0.85) return "Tempestade";
  if (rain > 0.15) return "Chuva";
  return "";
}

/** Rain doesn't fall in the desert, and up in the snow it isn't shown as rain. */
export function rainsIn(biome: string) {
  return biome !== "desert" && biome !== "snow";
}
