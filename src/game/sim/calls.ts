// Dinosaur calls (rugidos) — plain TS, shared by player, bots and multiplayer.
export const CALL_KINDS = ["friendly", "threat", "neutral", "alert"] as const;
export type CallKind = (typeof CALL_KINDS)[number];

export const CALL_NAMES: Record<CallKind, string> = {
  friendly: "Amizade",
  threat: "Ameaça",
  neutral: "Neutro",
  alert: "Alerta",
};

/** Seconds between two calls from the player. */
export const CALL_COOLDOWN = 2.5;

export function isCallKind(v: unknown): v is CallKind {
  return typeof v === "string" && (CALL_KINDS as readonly string[]).includes(v);
}

/** How far (m) a call is heard by wild dinosaurs — bigger animals carry further. */
export function callRadius(len: number) {
  return Math.min(120, 45 + len * 4);
}
