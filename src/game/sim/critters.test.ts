import { describe, expect, it } from "vitest";
import { DINO_BY_ID } from "../data/dinos";
import { CRITTER_INFO, canHuntCritters, catchCritter, createCritters, stepCritters, type Critter } from "./critters";
import { bodyLength } from "./growth";
import { heightAt, rng } from "./world";

const len = (id: string, g: number) => bodyLength(DINO_BY_ID[id]!, g);

function lizardAt(x: number, z: number): Critter {
  return { id: 0, kind: "lizard", variant: 0, x, y: heightAt(x, z), z, heading: 0, speed: 0, alt: 0, state: "idle", timer: 5, rest: 0, tx: x, tz: z, fleeX: x, fleeZ: z, phase: 0 };
}

describe("small critters", () => {
  it("only small carnivores can hunt them", () => {
    expect(canHuntCritters("carnivore", len("velociraptor", 1))).toBe(true);
    expect(canHuntCritters("carnivore", len("deinonychus", 1))).toBe(true);
    expect(canHuntCritters("carnivore", len("utahraptor", 0))).toBe(true); // a hatchling is small
    expect(canHuntCritters("carnivore", len("utahraptor", 1))).toBe(false);
    expect(canHuntCritters("carnivore", len("spinosaurus", 1))).toBe(false);
    expect(canHuntCritters("herbivore", len("psittacosaurus", 1))).toBe(false);
  });

  it("spawns insects, birds and lizards only on land", () => {
    const list = createCritters(-40, -100, rng(5));
    const alive = list.filter((c) => c.state !== "gone");
    expect(alive.length).toBeGreaterThan(20);
    for (const c of alive) expect(heightAt(c.x, c.z)).toBeGreaterThan(0.4);
    expect(new Set(alive.map((c) => c.kind)).size).toBeGreaterThan(1);
  });

  it("a catch within reach removes the critter; out of reach it fails", () => {
    const c = lizardAt(-40, -100);
    expect(catchCritter([c], c.x + 10, c.y, c.z, 3.5)).toBeNull();
    expect(catchCritter([c], c.x + 2, c.y, c.z, 3.5)).toBe(c);
    expect(c.state).toBe("gone");
    expect(CRITTER_INFO.lizard.food).toBeGreaterThan(0);
  });

  it("a lizard runs away from a predator that comes close", () => {
    const c = lizardAt(-40, -100);
    const w = { x: c.x + 3, y: c.y, z: c.z, len: 2, sprinting: false, alive: true };
    for (let i = 0; i < 20; i++) stepCritters([c], 0.05, w, rng(1));
    expect(c.state).toBe("flee");
    expect(Math.hypot(c.x - w.x, c.z - w.z)).toBeGreaterThan(5);
  });
});
