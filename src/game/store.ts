import { create } from "zustand";
import type { CallKind } from "./sim/calls";

export type Hud = {
  health: number; maxHealth: number; hunger: number; thirst: number; energy: number; growth: number;
  biome: string;
  canEat: boolean; canDrink: boolean; canAttack: boolean; eatLabel: string;
  sleeping: boolean; dead: boolean; deathReason: string;
  flying: boolean; altitude: number;
  coins: number; players: number;
  callReady: boolean; myCall: { kind: CallKind; id: number } | null;
  log: { id: number; text: string }[];
};

let logId = 0;
export const useHud = create<Hud & { set: (p: Partial<Hud>) => void; push: (t: string) => void }>((set) => ({
  health: 100, maxHealth: 100, hunger: 100, thirst: 100, energy: 100, growth: 0,
  biome: "", canEat: false, canDrink: false, canAttack: false, eatLabel: "Comer",
  sleeping: false, dead: false, deathReason: "", flying: false, altitude: 0, coins: 0, players: 1, log: [],
  callReady: true, myCall: null,
  set: (p) => set(p),
  push: (text) =>
    set((s) => ({ log: [...s.log.slice(-3), { id: ++logId, text }] })),
}));
