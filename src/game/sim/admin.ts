// Admin rules and command parsing — plain TypeScript so they stay unit-testable.
export const ADMIN_ACTIONS = ["kick", "mute", "clear", "growth", "coins", "notice"] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

export type AdminCommand = {
  id: string;
  action: AdminAction;
  payload: Record<string, unknown>;
};

/** Validate data read from the command table before letting it touch the live game. */
export function parseAdminCommand(row: { id?: unknown; action?: unknown; payload?: unknown }): AdminCommand | null {
  if (typeof row.id !== "string" || !row.id) return null;
  if (typeof row.action !== "string" || !ADMIN_ACTIONS.includes(row.action as AdminAction)) return null;
  if (!row.payload || typeof row.payload !== "object" || Array.isArray(row.payload)) return null;
  return { id: row.id, action: row.action as AdminAction, payload: row.payload as Record<string, unknown> };
}

export type AdminSlash =
  | { kind: "god" }
  | { kind: "clear" }
  | { kind: "teleport"; name: string }
  | { kind: "kick"; name: string }
  | { kind: "mute"; name: string; minutes: number }
  | { kind: "coins"; name: string; amount: number }
  | { kind: "growth"; name: string; growth: number }
  | { kind: "invalid"; message: string };

function boundedNumber(raw: string | undefined, fallback: number, min: number, max: number): number | null {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

/** Parse /tp, /kick, /mute, /god, /limpar, /moedas and /crescer. */
export function parseAdminSlash(raw: string): AdminSlash | null {
  const text = raw.trim();
  if (!text.startsWith("/")) return null;
  const parts = text.split(/\s+/);
  const command = (parts[0] ?? "").toLowerCase();
  const name = parts[1];
  const needName = (): AdminSlash | null => name ? null : { kind: "invalid", message: "Digite o nome do jogador depois do comando." };

  if (command === "/god") return { kind: "god" };
  if (command === "/limpar") return { kind: "clear" };
  if (command === "/tp" || command === "/kick") {
    return needName() ?? { kind: command === "/tp" ? "teleport" : "kick", name: name! };
  }
  if (command === "/mute") {
    const missing = needName();
    if (missing) return missing;
    const minutes = boundedNumber(parts[2], 5, 1, 1440);
    if (minutes === null) return { kind: "invalid", message: "O silenciamento deve durar de 1 a 1440 minutos." };
    return { kind: "mute", name: name!, minutes };
  }
  if (command === "/moedas") {
    const missing = needName();
    if (missing) return missing;
    const amount = boundedNumber(parts[2], 100, 1, 100000);
    if (amount === null || !Number.isInteger(amount)) return { kind: "invalid", message: "Use uma quantidade inteira de 1 a 100000 moedas." };
    return { kind: "coins", name: name!, amount };
  }
  if (command === "/crescer") {
    const missing = needName();
    if (missing) return missing;
    const percent = boundedNumber(parts[2], 100, 0, 100);
    if (percent === null) return { kind: "invalid", message: "O crescimento deve ficar entre 0 e 100%." };
    return { kind: "growth", name: name!, growth: percent / 100 };
  }
  return { kind: "invalid", message: "Comando desconhecido. Use /tp, /kick, /mute, /god, /limpar, /moedas ou /crescer." };
}
