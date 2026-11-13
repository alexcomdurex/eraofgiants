import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DINOS, STARTER_DINOS } from "../data/dinos";
import { freshVitals, stepVitals, eat } from "./survival";

const idle = { moving: false, sprinting: false, sleeping: false };
const walk = { moving: true, sprinting: false, sleeping: false };
const run = { moving: true, sprinting: true, sleeping: false };

function sim(seconds: number, a = idle, start = { ...freshVitals(100, 0), hunger: 100, thirst: 100 }) {
  let v = start;
  for (let t = 0; t < seconds; t += 0.1) v = stepVitals(v, 0.1, a);
  return v;
}

describe("survival", () => {
  it("hunger drains slowly: about 10 minutes from full to empty", () => {
    expect(sim(60).hunger).toBeCloseTo(90, 0);
    expect(sim(600).hunger).toBeLessThan(1);
  });
  it("thirst drains slowly: about 8 minutes from full to empty", () => {
    expect(sim(60).thirst).toBeCloseTo(87.5, 0);
    expect(sim(480).thirst).toBeLessThan(1);
  });
  it("energy only drops while sprinting", () => {
    const start = { ...freshVitals(100, 0), energy: 50 };
    expect(sim(2, run, start).energy).toBeLessThan(50);
    expect(sim(2, walk, start).energy).toBeGreaterThan(50);
  });
  it("starving hurts health and stops growth", () => {
    const start = { ...freshVitals(100, 0.2), hunger: 0, thirst: 0 };
    const v = sim(5, idle, start);
    expect(v.health).toBeLessThan(100);
    expect(v.growth).toBe(0.2);
  });
  it("well-fed dinosaurs grow over time", () => {
    expect(sim(60).growth).toBeGreaterThan(0);
  });
  it("eating raises hunger, capped at 100", () => {
    expect(eat({ ...freshVitals(100, 0), hunger: 95 }).hunger).toBe(100);
  });
});

describe("catalogue", () => {
  it("has the 19 requested species split by diet", () => {
    expect(DINOS).toHaveLength(19);
    expect(DINOS.filter((d) => d.diet === "herbivore")).toHaveLength(8);
    expect(DINOS.filter((d) => d.diet === "carnivore")).toHaveLength(11);
  });
  it("starter dinosaurs are psittacosaurus and velociraptor", () => {
    expect(STARTER_DINOS.sort()).toEqual(["psittacosaurus", "velociraptor"]);
  });
  it("prices shown in the menu match the database price list", () => {
    const sql = readFileSync("drizzle/migrations/0000_era_of_giants_profiles.sql", "utf8");
    for (const d of DINOS) {
      const m = sql.match(new RegExp(`WHEN '${d.id}' THEN (\\d+)`));
      expect(m?.[1], d.id).toBe(String(d.price));
    }
  });
});
