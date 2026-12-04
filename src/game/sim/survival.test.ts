import { describe, expect, it } from "vitest";
import { nextSinking } from "./survival";
import { readdirSync, readFileSync } from "node:fs";
import { DINOS, STARTER_DINOS } from "../data/dinos";
import { damage, energyRate, freshVitals, isDead, stepVitals, eat } from "./survival";
import { canTakeOff, verticalSpeed } from "./flight";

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

describe("death", () => {
  it("a well-fed dinosaur hit to zero health stays dead (no healing back)", () => {
    const v = damage({ ...freshVitals(100, 0.5), hunger: 100, thirst: 100 }, 100);
    expect(isDead(v)).toBe(true);
    expect(isDead(sim(10, idle, v))).toBe(true);
  });
  it("no healing for a while after taking damage", () => {
    const v = damage({ ...freshVitals(100, 0.5), hunger: 100, thirst: 100 }, 30);
    expect(sim(5, idle, v).health).toBe(70);
  });
});

describe("flying and swimming cost energy", () => {
  it("flying drains energy, climbing drains more", () => {
    const fly = energyRate({ moving: true, sprinting: false, sleeping: false, flying: true });
    const climb = energyRate({ moving: true, sprinting: false, sleeping: false, flying: true, climbing: true });
    expect(fly).toBeLessThan(0);
    expect(climb).toBeLessThan(fly);
  });
  it("swimming drains energy, much less for strong swimmers", () => {
    const land = energyRate({ moving: true, sprinting: false, sleeping: false, swimming: true });
    const croc = energyRate({ moving: true, sprinting: false, sleeping: false, swimming: true, aquatic: true });
    expect(land).toBeLessThan(0);
    expect(croc).toBeLessThan(0);
    expect(croc).toBeGreaterThan(land);
  });
  it("an exhausted flyer cannot climb or take off, only glide down", () => {
    expect(canTakeOff(5)).toBe(false);
    expect(verticalSpeed({ up: true, down: false, landing: false, takeoff: 0, energy: 0 })).toBeLessThan(0);
  });
});

describe("catalogue", () => {
  it("has the 27 requested species split by diet", () => {
    expect(DINOS).toHaveLength(27);
    expect(DINOS.filter((d) => d.diet === "herbivore")).toHaveLength(14);
    expect(DINOS.filter((d) => d.diet === "carnivore")).toHaveLength(13);
  });
  it("only the Pteranodon and Quetzalcoatlus can fly", () => {
    expect(DINOS.filter((d) => d.fly).map((d) => d.id).sort()).toEqual(["pteranodon", "quetzalcoatlus"]);
  });
  it("starter dinosaurs are psittacosaurus and velociraptor", () => {
    expect(STARTER_DINOS.sort()).toEqual(["psittacosaurus", "velociraptor"]);
  });
  it("includes the six newly requested herbivores", () => {
    for (const id of ["brachiosaurus", "patagotitan", "plateosaurus", "euskelosaurus", "styracosaurus", "therizinosaurus"])
      expect(DINOS.find((d) => d.id === id)?.diet, id).toBe("herbivore");
  });
  it("prices shown in the menu match the latest database price list", () => {
    const dir = "drizzle/migrations";
    const latest = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
      .filter((f) => readFileSync(`${dir}/${f}`, "utf8").includes("FUNCTION public.dino_price")).pop()!;
    const sql = readFileSync(`${dir}/${latest}`, "utf8");
    for (const d of DINOS) {
      const m = sql.match(new RegExp(`WHEN '${d.id}' THEN (\\d+)`));
      expect(m?.[1], d.id).toBe(String(d.price));
    }
  });
});


describe("sinking", () => {
  it("sinks when energy runs out in deep water", () => { expect(nextSinking(false, true, 0)).toBe(true); });
  it("keeps sinking until rested", () => { expect(nextSinking(true, true, 5)).toBe(true); expect(nextSinking(true, true, 20)).toBe(false); });
  it("never sinks on land", () => { expect(nextSinking(true, false, 0)).toBe(false); });
});
