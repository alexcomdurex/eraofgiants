// Flight rules for pterosaurs — plain TS.
export const TAKEOFF_MIN_ENERGY = 15;
export const TAKEOFF_COST = 8;
export const TAKEOFF_TIME = 1.2; // seconds of automatic climb after leaving the ground
export const CLIMB_RATE = 7; // m/s up while holding Subir
export const DIVE_RATE = 14; // m/s down while holding Descer
export const GLIDE_SINK = 0.5; // m/s slow sink while just gliding
export const EXHAUSTED_SINK = 4.5; // m/s forced descent with no energy
export const LAND_RATE = 8; // m/s descent while landing
export const MAX_ALTITUDE = 140; // metres above ground/sea
export const MIN_CRUISE = 0.35; // fraction of flight speed kept even with no input
export const BOOST = 1.4;

export function canTakeOff(energy: number) {
  return energy >= TAKEOFF_MIN_ENERGY;
}

export type FlightInput = { up: boolean; down: boolean; landing: boolean; takeoff: number; energy: number };

/** Target vertical speed (m/s, + is up). With no energy a flyer can only glide down. */
export function verticalSpeed(i: FlightInput): number {
  if (i.takeoff > 0) return CLIMB_RATE * 1.2;
  if (i.landing) return -LAND_RATE;
  if (i.energy <= 0) return -EXHAUSTED_SINK;
  if (i.up && !i.down) return CLIMB_RATE;
  if (i.down && !i.up) return -DIVE_RATE;
  return -GLIDE_SINK;
}

/** Forward air speed for a flyer with base flight speed `fly`. */
export function airSpeed(fly: number, stick: number, boost: boolean, energy: number) {
  if (energy <= 0) return fly * 0.45;
  return fly * (MIN_CRUISE + (1 - MIN_CRUISE) * Math.min(1, stick)) * (boost ? BOOST : 1);
}
