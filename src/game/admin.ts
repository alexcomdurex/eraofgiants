import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { rt } from "./runtime";
import { clamp01, maxHealth } from "./sim/growth";
import { heightAt } from "./sim/world";
import { parseAdminSlash, type AdminAction, type AdminCommand } from "./sim/admin";
import { useHud } from "./store";

export type AdminTarget = { userId: string; name: string; sp: string; current: boolean };

export function adminTargets(): AdminTarget[] {
  const r = rt();
  const others = [...r.remotes.values()]
    .filter((s) => typeof s.userId === "string" && s.userId.length > 0)
    .map((s) => ({ userId: s.userId, name: s.name, sp: s.sp, current: false }));
  return [{ userId: r.userId, name: r.username, sp: r.spec.id, current: true }, ...others];
}

function requireAdmin() {
  if (!rt().isAdmin) throw new Error("Apenas contas ADM podem usar este poder.");
}

export async function issueAdminCommand(targetUserId: string, action: AdminAction, payload: Record<string, string | number> = {}) {
  requireAdmin();
  const r = rt();
  const { error } = await supabase.from("admin_commands").insert({
    actor_id: r.userId,
    target_user_id: targetUserId,
    action,
    payload: payload as NonNullable<Json>,
  });
  if (error) throw error;
}

export async function grantCoins(target: AdminTarget, amount: number) {
  requireAdmin();
  if (!Number.isInteger(amount) || amount < 1 || amount > 100000) throw new Error("Use de 1 a 100000 moedas inteiras.");
  const { data, error } = await supabase.rpc("admin_grant_coins", { p_target: target.userId, p_amount: amount });
  if (error) throw error;
  await issueAdminCommand(target.userId, "coins", { coins: data.coins, amount });
  return `${target.name} recebeu ${amount} moedas.`;
}

export async function setTargetGrowth(target: AdminTarget, growth: number) {
  requireAdmin();
  if (!Number.isFinite(growth) || growth < 0 || growth > 1) throw new Error("O crescimento deve ficar entre 0 e 100%.");
  const { error } = await supabase.rpc("admin_set_growth", { p_target: target.userId, p_dino: target.sp, p_growth: growth });
  if (error) throw error;
  await issueAdminCommand(target.userId, "growth", { dino: target.sp, growth });
  return `${target.name} agora está com ${Math.round(growth * 100)}% de crescimento.`;
}

export async function muteTarget(target: AdminTarget, minutes = 5) {
  if (target.current) throw new Error("Você não pode silenciar a si mesmo.");
  const until = new Date(Date.now() + minutes * 60_000).toISOString();
  await issueAdminCommand(target.userId, "mute", { until });
  return `${target.name} foi silenciado por ${minutes} minutos.`;
}

export async function kickTarget(target: AdminTarget) {
  if (target.current) throw new Error("Você não pode expulsar a si mesmo.");
  await issueAdminCommand(target.userId, "kick");
  return `${target.name} foi removido do mundo.`;
}

export async function clearWorldChat() {
  requireAdmin();
  const unique = [...new Map(adminTargets().map((t) => [t.userId, t])).values()];
  await Promise.all(unique.map((t) => issueAdminCommand(t.userId, "clear")));
  return `Limpeza do chat enviada para ${unique.length} ${unique.length === 1 ? "jogador" : "jogadores"}.`;
}

export function teleportTo(target: AdminTarget) {
  requireAdmin();
  if (target.current) return "Você já está no seu próprio dinossauro.";
  const remote = rt().remotes.get([...rt().remotes.entries()].find(([, s]) => s.userId === target.userId)?.[0] ?? "");
  if (!remote) throw new Error("Esse jogador não está mais online.");
  const p = rt().player;
  p.x = remote.x + 3;
  p.z = remote.z + 3;
  p.y = Math.max(heightAt(p.x, p.z), 0);
  p.heading = remote.ry;
  p.speed = 0;
  p.flying = false;
  p.landing = false;
  p.swimming = false;
  p.sleeping = false;
  return `Você foi até ${target.name}.`;
}

export function toggleGodMode() {
  requireAdmin();
  const r = rt();
  if (!r.player.alive) throw new Error("O modo imortal só pode ser ativado durante uma vida.");
  r.godMode = !r.godMode;
  if (r.godMode) r.vitals = { ...r.vitals, health: r.vitals.maxHealth };
  useHud.getState().set({ godMode: r.godMode });
  return r.godMode ? "Modo imortal ativado." : "Modo imortal desativado.";
}

export async function runAdminSlash(text: string): Promise<string> {
  const command = parseAdminSlash(text);
  if (!command) return "";
  if (command.kind === "invalid") return command.message;
  requireAdmin();
  if (command.kind === "god") return toggleGodMode();
  if (command.kind === "clear") return clearWorldChat();
  const target = adminTargets().find((t) => t.name.toLowerCase() === command.name.toLowerCase());
  if (!target) return `${command.name} não está online.`;
  if (command.kind === "teleport") return teleportTo(target);
  if (command.kind === "kick") return kickTarget(target);
  if (command.kind === "mute") return muteTarget(target, command.minutes);
  if (command.kind === "coins") return grantCoins(target, command.amount);
  return setTargetGrowth(target, command.growth);
}

/** Apply a database-authorized command addressed to this signed-in account. */
export function applyAdminCommand(command: AdminCommand) {
  const r = rt();
  const hud = useHud.getState();
  const payload = command.payload;
  if (command.action === "kick") {
    r.input.keys.clear();
    r.input.jx = 0;
    r.input.jy = 0;
    r.player.alive = false;
    r.player.speed = 0;
    hud.set({ kicked: true, adminOpen: false, chatOpen: false, chatUnread: 0 });
    return;
  }
  if (command.action === "mute") {
    const until = typeof payload["until"] === "string" ? Date.parse(payload["until"]) : 0;
    r.mutedUntil = Number.isFinite(until) ? Math.max(0, until) : 0;
    hud.set({ mutedUntil: r.mutedUntil });
    hud.push(r.mutedUntil > Date.now() ? "Um ADM silenciou seu chat temporariamente." : "Seu chat foi liberado.");
    return;
  }
  if (command.action === "clear") {
    r.remoteChats.clear();
    hud.set({ chat: [], chatOpen: false, chatUnread: 0, myChat: null });
    hud.push("O chat foi limpo por um ADM.");
    return;
  }
  if (command.action === "growth") {
    const growth = typeof payload["growth"] === "number" ? clamp01(payload["growth"]) : null;
    if (growth === null || payload["dino"] !== r.spec.id) return;
    const newMax = maxHealth(r.spec, growth);
    r.vitals = { ...r.vitals, growth, maxHealth: newMax, health: Math.min(newMax, Math.max(1, r.vitals.health)) };
    hud.set({ growth, maxHealth: newMax, health: r.vitals.health });
    hud.push(`Um ADM definiu seu crescimento para ${Math.round(growth * 100)}%.`);
    return;
  }
  if (command.action === "coins") {
    const coins = typeof payload["coins"] === "number" ? Math.max(0, Math.round(payload["coins"])) : null;
    const amount = typeof payload["amount"] === "number" ? Math.max(0, Math.round(payload["amount"])) : 0;
    if (coins !== null) hud.set({ coins });
    hud.push(`Você recebeu ${amount} moedas de um ADM!`);
    return;
  }
  if (command.action === "notice" && typeof payload["text"] === "string") {
    hud.push(payload["text"].slice(0, 200));
  }
}
