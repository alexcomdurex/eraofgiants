import { describe, expect, it } from "vitest";
import { DAY_CYCLE_MS, clockLabel, daylight, sunDirection, timeOfDay } from "./daynight";

describe("day/night", () => {
  it("noon is bright, midnight dark", () => {
    expect(daylight(0.5)).toBe(1);
    expect(daylight(0)).toBe(0);
    expect(sunDirection(0.5)[1]).toBeCloseTo(1);
  });
  it("time comes from the shared clock and wraps", () => {
    expect(timeOfDay(DAY_CYCLE_MS / 2)).toBeCloseTo(0.5);
    expect(timeOfDay(DAY_CYCLE_MS * 3 + DAY_CYCLE_MS / 4)).toBeCloseTo(0.25);
    expect(clockLabel(0.5)).toBe("12:00");
  });
});
