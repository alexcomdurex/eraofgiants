import { describe, expect, it } from "vitest";
import { parseAdminCommand, parseAdminSlash } from "./admin";

describe("admin commands", () => {
  it("only accepts the moderation actions known by the game", () => {
    expect(parseAdminCommand({ id: "cmd-1", action: "kick", payload: {} })?.action).toBe("kick");
    expect(parseAdminCommand({ id: "cmd-2", action: "make-me-admin", payload: {} })).toBeNull();
    expect(parseAdminCommand({ id: "cmd-3", action: "mute", payload: "bad" })).toBeNull();
  });

  it("mutes for five minutes by default and enforces the one-minute minimum", () => {
    expect(parseAdminSlash("/mute AlexEOG")).toEqual({ kind: "mute", name: "AlexEOG", minutes: 5 });
    expect(parseAdminSlash("/mute AlexEOG 0")?.kind).toBe("invalid");
  });

  it("limits coin grants to whole amounts from 1 to 100000", () => {
    expect(parseAdminSlash("/moedas AlexEOG 250")).toEqual({ kind: "coins", name: "AlexEOG", amount: 250 });
    expect(parseAdminSlash("/moedas AlexEOG 2.5")?.kind).toBe("invalid");
    expect(parseAdminSlash("/moedas AlexEOG 100001")?.kind).toBe("invalid");
  });

  it("converts growth percentages and rejects values outside 0 to 100", () => {
    expect(parseAdminSlash("/crescer AlexEOG 66")).toEqual({ kind: "growth", name: "AlexEOG", growth: 0.66 });
    expect(parseAdminSlash("/crescer AlexEOG 101")?.kind).toBe("invalid");
  });

  it("parses teleport, kick, god mode and chat clearing without broadcasting them", () => {
    expect(parseAdminSlash("/tp AlexEOG")).toEqual({ kind: "teleport", name: "AlexEOG" });
    expect(parseAdminSlash("/kick AlexEOG")).toEqual({ kind: "kick", name: "AlexEOG" });
    expect(parseAdminSlash("/god")).toEqual({ kind: "god" });
    expect(parseAdminSlash("/limpar")).toEqual({ kind: "clear" });
    expect(parseAdminSlash("mensagem normal")).toBeNull();
  });
});
