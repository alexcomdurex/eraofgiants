import { describe, expect, it } from "vitest";
import { DINOS } from "../data/dinos";
import { anatomyFor } from "./anatomy";

function anatomy(id: string) {
  const spec = DINOS.find((d) => d.id === id);
  if (!spec) throw new Error(`Missing species: ${id}`);
  return anatomyFor(spec);
}

describe("reconstruction choices", () => {
  it("keeps both playable pterosaurs toothless", () => {
    expect(anatomy("pteranodon").teeth).toBe(false);
    expect(anatomy("quetzalcoatlus").teeth).toBe(false);
  });
  it("uses covered theropod teeth, not crocodilian lips", () => {
    expect(anatomy("allosaurus").lips).toBe(true);
    expect(anatomy("sarcosuchus").lips).toBe(false);
  });
  it("retains raptor feathers and a stiffened tail", () => {
    expect(anatomy("velociraptor").feathered).toBe(true);
    expect(anatomy("velociraptor").stiffTail).toBe(true);
  });
  it("does not give Carnotaurus functional claws", () => {
    expect(anatomy("carnotaurus").handDigits).toBe(4);
    expect(anatomy("carnotaurus").handClaws).toBe(false);
  });
  it("adds only the fossil-supported Psittacosaurus tail bristles", () => {
    expect(anatomy("psittacosaurus").bristles).toBe(true);
    expect(anatomy("triceratops").bristles).toBe(false);
  });
});