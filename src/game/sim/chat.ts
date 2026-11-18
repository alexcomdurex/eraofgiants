// Chat rules shared by sending and receiving: plain TypeScript, unit-tested.
export const CHAT_MAX = 120;
/** at most CHAT_BURST messages inside CHAT_WINDOW_MS, and never faster than CHAT_GAP_MS */
export const CHAT_BURST = 4;
export const CHAT_WINDOW_MS = 10_000;
export const CHAT_GAP_MS = 700;
export const CHAT_HISTORY = 40;

/** Trim, drop control characters, collapse spaces and cap the length. Empty → null. */
export function cleanChat(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return Array.from(text).slice(0, CHAT_MAX).join("");
}

/** Whether a new message may be sent now, given the send times of recent messages. */
export function canSendChat(sentAt: number[], now: number): boolean {
  const recent = sentAt.filter((t) => now - t < CHAT_WINDOW_MS);
  if (recent.length >= CHAT_BURST) return false;
  const last = recent.length ? Math.max(...recent) : -Infinity;
  return now - last >= CHAT_GAP_MS;
}
