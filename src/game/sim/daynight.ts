// Day/night cycle from the wall clock, so every player sees the same time of day.
export const DAY_CYCLE_MS = 20 * 60 * 1000; // one full day = 20 real minutes
export const NIGHT_MIN_LIGHT = 0.28; // nights stay readable

/** 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset. */
export function timeOfDay(nowMs: number): number {
  return (((nowMs % DAY_CYCLE_MS) + DAY_CYCLE_MS) % DAY_CYCLE_MS) / DAY_CYCLE_MS;
}

/** Unit sun direction [x, y, z]; y < 0 means below the horizon. */
export function sunDirection(t: number): [number, number, number] {
  const a = (t - 0.25) * Math.PI * 2;
  const y = Math.sin(a);
  const h = Math.cos(a);
  return [h * 0.75, y, -h * 0.5 - 0.35 * Math.abs(y)];
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** 0 at night, 1 in full day. */
export function daylight(t: number): number {
  return smooth(-0.12, 0.25, sunDirection(t)[1]);
}

/** 1 around sunrise/sunset, for warm tints. */
export function dusk(t: number): number {
  const y = sunDirection(t)[1];
  return Math.max(0, 1 - Math.abs(y) / 0.25);
}

export function clockLabel(t: number): string {
  const mins = Math.floor(t * 24 * 60);
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}
