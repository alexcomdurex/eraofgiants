import { describe, expect, it } from "vitest";
import { CHAT_MAX, canSendChat, cleanChat } from "./chat";

describe("chat", () => {
  it("cleans text and rejects empty messages", () => {
    expect(cleanChat("  olá   pessoal \n ")).toBe("olá pessoal");
    expect(cleanChat("   ")).toBeNull();
    expect(cleanChat(42)).toBeNull();
  });

  it("caps messages at the maximum length", () => {
    expect(cleanChat("a".repeat(500))).toHaveLength(CHAT_MAX);
  });

  it("limits how fast a player can send", () => {
    expect(canSendChat([], 10_000)).toBe(true);
    expect(canSendChat([9_800], 10_000)).toBe(false); // too soon after the last one
    expect(canSendChat([1_000, 3_000, 5_000, 7_000], 9_000)).toBe(false); // 4 in 10 s
    expect(canSendChat([1_000, 3_000, 5_000, 7_000], 11_500)).toBe(true); // oldest expired
  });
});
