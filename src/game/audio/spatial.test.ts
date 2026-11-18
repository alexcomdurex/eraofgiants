import { describe, expect, it } from "vitest";
import { soundscape } from "../sim/soundscape";
import { spatial } from "./spatial";

describe("som posicionado para voadores", () => {
  const flyer = { x: 0, y: 40, z: 0, yaw: 0 }; // 40 m up, camera looking +z (right = -x)

  it("a sound almost straight below stays centred instead of flipping ears", () => {
    const a = spatial(flyer, { x: 0.3, y: 0, z: 0 }, 10);
    const b = spatial(flyer, { x: -0.3, y: 0, z: 0 }, 10);
    expect(Math.abs(a.pan)).toBeLessThan(0.02);
    expect(Math.abs(b.pan)).toBeLessThan(0.02);
  });

  it("a sound on the camera's right is heard on the right, on the left on the left", () => {
    const ground = { x: 0, y: 1, z: 0, yaw: 0 };
    expect(spatial(ground, { x: -30, y: 1, z: 0 }, 10).pan).toBeGreaterThan(0.8);
    expect(spatial(ground, { x: 30, y: 1, z: 0 }, 10).pan).toBeLessThan(-0.8);
  });

  it("altitude counts as distance: high up, a roar on the ground is quieter", () => {
    const near = spatial({ x: 0, y: 1, z: 0, yaw: 0 }, { x: 5, y: 0, z: 0 }, 10).gain;
    const high = spatial(flyer, { x: 5, y: 0, z: 0 }, 10).gain;
    expect(near).toBe(1);
    expect(high).toBeLessThan(0.4);
  });

  it("flying high fades the insects and brings in the wind", () => {
    let x = 0;
    while (soundscape(x, 0, false).insects < 0.2 && x < 3000) x += 37;
    const ground = soundscape(x, 0, false, 0);
    const sky = soundscape(x, 0, false, 40);
    expect(sky.insects).toBe(0);
    expect(sky.wind).toBeGreaterThan(ground.wind);
  });
});
