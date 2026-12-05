// Ambient sound mix per biome — plain TS so the audio layer only plays numbers.
import { biomeAt, heightAt, type Biome } from "./world";

export type Mix = { wind: number; surf: number; insects: number; birds: number; gulls: number; underwater: number; rain: number };
type Profile = Omit<Mix, "underwater" | "rain">;

export const BIOME_SOUND: Record<Biome, Profile> = {
  desert: { wind: 0.95, surf: 0, insects: 0.12, birds: 0, gulls: 0 },
  badlands: { wind: 0.75, surf: 0, insects: 0.3, birds: 0.08, gulls: 0 },
  savanna: { wind: 0.35, surf: 0, insects: 0.85, birds: 0.35, gulls: 0 },
  temperate: { wind: 0.25, surf: 0, insects: 0.35, birds: 0.95, gulls: 0 },
  sequoia: { wind: 0.5, surf: 0, insects: 0.15, birds: 0.6, gulls: 0 },
  coast: { wind: 0.4, surf: 1, insects: 0.1, birds: 0.1, gulls: 0.85 },
  snow: { wind: 1, surf: 0, insects: 0, birds: 0.05, gulls: 0 },
  ocean: { wind: 0.65, surf: 1, insects: 0, birds: 0, gulls: 0.35 },
};

const RING = 50;
const OFFS: [number, number][] = [[0, 0]];
for (let i = 0; i < 8; i++) OFFS.push([Math.sin((i / 8) * Math.PI * 2) * RING, Math.cos((i / 8) * Math.PI * 2) * RING]);

/** Height (m) above ground at which ground sounds have faded out and wind dominates. */
export const SKY_HEIGHT = 35;

export function soundscape(x: number, z: number, swimming: boolean, altitude = 0, rain = 0): Mix {
  const m: Mix = { wind: 0, surf: 0, insects: 0, birds: 0, gulls: 0, underwater: swimming ? 1 : 0, rain };
  let water = 0;
  for (const [dx, dz] of OFFS) {
    const p = BIOME_SOUND[biomeAt(x + dx, z + dz)];
    m.wind += p.wind; m.surf += p.surf; m.insects += p.insects; m.birds += p.birds; m.gulls += p.gulls;
    if (heightAt(x + dx, z + dz) < -0.2) water++;
  }
  const n = OFFS.length;
  m.wind /= n; m.surf /= n; m.insects /= n; m.birds /= n; m.gulls /= n;
  // lakes inland lap softly
  m.surf = Math.max(m.surf, (water / n) * 0.55);
  // flying: the ground fades away and the wind takes over
  const k = Math.max(0, Math.min(1, altitude / SKY_HEIGHT));
  if (k > 0) {
    m.insects *= 1 - k;
    m.birds *= 1 - 0.6 * k;
    m.surf *= 1 - 0.7 * k;
    m.wind += (1 - m.wind) * 0.8 * k;
  }
  if (rain > 0) { m.insects *= 1 - rain; m.birds *= 1 - rain; m.wind = Math.max(m.wind, rain * 0.6); }
  return m;
}
