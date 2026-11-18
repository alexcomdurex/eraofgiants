// Where a positioned sound sits for the listener — plain TS (no Web Audio) so it is unit-testable.
// We pan in stereo ourselves instead of using a 3D PannerNode: the 3D panner hard-flips a sound
// between ears when it is almost straight below/above the listener (a flyer passing over bots).

export type Ear = { x: number; y: number; z: number; yaw: number };
export type Pos = { x: number; y: number; z: number };

/** Stereo pan (-1 left … 1 right) and distance gain (0…1) of `pos` heard from `ear`. */
export function spatial(ear: Ear, pos: Pos, refDistance: number, rolloff = 1.15) {
  const dx = pos.x - ear.x, dy = pos.y - ear.y, dz = pos.z - ear.z;
  // camera right in world space (matches the movement code in GameLoop)
  const rx = -Math.cos(ear.yaw), rz = Math.sin(ear.yaw);
  const side = dx * rx + dz * rz;
  const d = Math.hypot(dx, dy, dz);
  // side / distance fades smoothly to centre as the sound moves overhead or underneath
  const pan = Math.max(-1, Math.min(1, (side / Math.max(d, 1)) * 0.9));
  const gain = refDistance / (refDistance + rolloff * (Math.max(d, refDistance) - refDistance));
  return { pan, gain, d };
}
