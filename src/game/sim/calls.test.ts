import { describe, expect, it } from "vitest";
import { DINO_BY_ID } from "../data/dinos";
import { createBots, reactToCall, stepBots, type Bot } from "./bots";
import { CALL_COOLDOWN, CALL_KINDS, CALL_NAMES, callRadius } from "./calls";
import { soundscape } from "./soundscape";

function botAt(id: string, x: number, z: number, growth = 1): Bot {
  const b = createBots(1)[0]!;
  b.spec = DINO_BY_ID[id]!;
  b.x = x; b.z = z; b.growth = growth; b.mode = "wander";
  return b;
}
const noop = { hitPlayer: () => {} };

describe("rugidos", () => {
  it("has the four calls: amizade, ameaça, neutro e alerta", () => {
    expect(CALL_KINDS.map((k) => CALL_NAMES[k])).toEqual(["Amizade", "Ameaça", "Neutro", "Alerta"]);
    expect(CALL_COOLDOWN).toBe(2.5);
  });

  it("a threat from a bigger animal makes smaller ones run away", () => {
    const small = botAt("velociraptor", 10, 0, 0.5);
    reactToCall([small], { kind: "threat", x: 0, z: 0, len: 12, speciesId: "spinosaurus", diet: "carnivore" });
    stepBots([small], 0.1, { x: 500, z: 500, len: 12, diet: "carnivore", alive: true }, noop);
    expect(small.mode).toBe("flee");
  });

  it("a threat from a smaller animal provokes bigger ones", () => {
    const big = botAt("allosaurus", 10, 0, 1);
    reactToCall([big], { kind: "threat", x: 0, z: 0, len: 2, speciesId: "velociraptor", diet: "carnivore" });
    expect(big.provoked).toBeGreaterThan(0);
    expect(big.scared).toBeLessThanOrEqual(0);
  });

  it("a friendly call stops a same-species carnivore from hunting the player", () => {
    const raptor = botAt("utahraptor", 15, 0, 1);
    const player = { x: 0, z: 0, len: 4, diet: "carnivore" as const, alive: true };
    reactToCall([raptor], { kind: "friendly", x: 0, z: 0, len: 4, speciesId: "utahraptor", diet: "carnivore" });
    for (let i = 0; i < 20; i++) stepBots([raptor], 0.1, player, noop);
    expect(raptor.mode).not.toBe("chase");
  });

  it("an alert makes nearby herbivores flee but not carnivores", () => {
    const herb = botAt("triceratops", 20, 0);
    const carn = botAt("allosaurus", -20, 0);
    reactToCall([herb, carn], { kind: "alert", x: 0, z: 0, len: 5, speciesId: "gallimimus", diet: "herbivore" });
    expect(herb.scared).toBeGreaterThan(0);
    expect(carn.scared).toBeLessThanOrEqual(0);
  });

  it("animals beyond hearing range ignore the call", () => {
    const far = botAt("gallimimus", callRadius(5) + 5, 0, 0.4);
    expect(reactToCall([far], { kind: "threat", x: 0, z: 0, len: 5, speciesId: "allosaurus", diet: "carnivore" })).toBe(0);
  });

  it("same species answer a neutral call", () => {
    const b = botAt("parasaurolophus", 10, 0);
    reactToCall([b], { kind: "neutral", x: 0, z: 0, len: 9, speciesId: "parasaurolophus", diet: "herbivore" });
    expect(b.pendingCall).toBe("neutral");
  });
});

describe("sons ambientes", () => {
  it("open sea is loud surf with no birds; inland savanna has insects and no surf", () => {
    const sea = soundscape(700, 0, false);
    expect(sea.surf).toBeGreaterThan(0.8);
    expect(sea.birds).toBe(0);
    const sav = soundscape(0, 0, false);
    expect(sav.insects).toBeGreaterThan(0.4);
  });
  it("swimming switches to the underwater bed", () => {
    expect(soundscape(700, 0, true).underwater).toBe(1);
  });
});
