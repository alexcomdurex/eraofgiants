import { describe, expect, it } from "vitest";
import { DINOS, DINO_BY_ID } from "../data/dinos";
import { bodyLength } from "../sim/growth";
import { callDuration, voiceFor } from "./voices";

const f0 = (id: string, growth: number) => {
  const spec = DINO_BY_ID[id]!;
  return voiceFor(spec, bodyLength(spec, growth)).f0;
};

describe("voices follow body size", () => {
  it("every species sounds deeper as an adult than as a hatchling", () => {
    for (const d of DINOS) expect(f0(d.id, 1), d.id).toBeLessThan(f0(d.id, 0));
  });
  it("small animals are high-pitched, giants are deep", () => {
    expect(f0("psittacosaurus", 1)).toBeGreaterThan(300);
    expect(f0("velociraptor", 1)).toBeGreaterThan(300);
    expect(f0("spinosaurus", 1)).toBeLessThan(100);
    expect(f0("patagotitan", 1)).toBeLessThan(f0("triceratops", 1));
  });
  it("an adult giant is deeper than an adult small dinosaur", () => {
    expect(f0("brachiosaurus", 1)).toBeLessThan(f0("plateosaurus", 1));
    expect(f0("plateosaurus", 1)).toBeLessThan(f0("gallimimus", 0));
  });
  it("big animals call slower (longer) than small ones", () => {
    expect(callDuration("threat", 31)).toBeGreaterThan(callDuration("threat", 2));
  });
});
