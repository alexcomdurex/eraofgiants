import { create } from "zustand";
import type { CallKind } from "./sim/calls";
import { CHAT_HISTORY } from "./sim/chat";

export type Hud = {
  health: number; maxHealth: number; hunger: number; thirst: number; energy: number; growth: number;
  biome: string;
  canEat: boolean; canDrink: boolean; canAttack: boolean; eatLabel: string;
  sleeping: boolean; dead: boolean; deathReason: string;
  flying: boolean; altitude: number; canDive: boolean;
  coins: number; players: number;
  isAdmin: boolean; adminOpen: boolean; godMode: boolean; kicked: boolean; mutedUntil: number;
  callReady: boolean; myCall: { kind: CallKind; id: number } | null;
  log: { id: number; text: string }[];
  chat: ChatLine[]; chatOpen: boolean; chatUnread: number;
  myChat: { text: string; id: number; admin: boolean } | null;
};

export type ChatLine = { id: number; name: string; text: string; mine: boolean; admin: boolean; at: number };

let logId = 0;
export const useHud = create<Hud & {
  set: (p: Partial<Hud>) => void; push: (t: string) => void;
  pushChat: (l: Omit<ChatLine, "id" | "at">) => void;
}>((set) => ({
  health: 100, maxHealth: 100, hunger: 100, thirst: 100, energy: 100, growth: 0,
  biome: "", canEat: false, canDrink: false, canAttack: false, eatLabel: "Comer",
  sleeping: false, dead: false, deathReason: "", flying: false, altitude: 0, canDive: false, coins: 0, players: 1, log: [],
  isAdmin: false, adminOpen: false, godMode: false, kicked: false, mutedUntil: 0,
  callReady: true, myCall: null,
  chat: [], chatOpen: false, chatUnread: 0, myChat: null,
  set: (p) => set(p),
  push: (text) =>
    set((s) => ({ log: [...s.log.slice(-3), { id: ++logId, text }] })),
  pushChat: (l) =>
    set((s) => ({
      chat: [...s.chat.slice(-(CHAT_HISTORY - 1)), { ...l, id: ++logId, at: Date.now() }],
      chatUnread: s.chatOpen || l.mine ? 0 : s.chatUnread + 1,
    })),
}));
