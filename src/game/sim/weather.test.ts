import { describe, expect, it } from "vitest";
import { FLOOD_MAX, WEATHER_SLOT_MS, floodLevel, rainIntensity, slotRain } from "./weather";

const storm = (() => { for (let i = 1000; ; i++) if (slotRain(i) === 1 && slotRain(i - 1) === 0 && slotRain(i - 2) === 0 && slotRain(i - 3) === 0) return i; })();

describe("weather", () => {
  it("is the same for everyone at the same time", () => { expect(rainIntensity(123456789)).toBe(rainIntensity(123456789)); });
  it("only floods after a storm", () => {
    expect(floodLevel((storm - 0.5) * WEATHER_SLOT_MS)).toBe(0);
    expect(floodLevel((storm + 0.5) * WEATHER_SLOT_MS)).toBeGreaterThan(0);
  });
  it("flood peaks at the end of the storm and drains", () => {
    expect(floodLevel((storm + 0.999) * WEATHER_SLOT_MS)).toBeGreaterThan(FLOOD_MAX * 0.95);
    expect(floodLevel((storm + 1.5) * WEATHER_SLOT_MS)).toBeLessThan(FLOOD_MAX);
  });
  it("storm rain is at full strength mid-storm", () => { expect(rainIntensity((storm + 0.5) * WEATHER_SLOT_MS)).toBe(1); });
});
