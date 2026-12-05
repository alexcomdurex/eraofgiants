// Client-authoritative state sync over Lovable Cloud realtime (broadcast + presence).
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { DINO_BY_ID } from "../data/dinos";
import { DinoModel, newMotion, type Motion } from "../scene/DinoModel";
import { rt, type RemoteState } from "../runtime";
import { bodyLength } from "../sim/growth";
import { damage } from "../sim/survival";
import { audio } from "../audio/engine";
import { reactToCall } from "../sim/bots";
import { CALL_NAMES, isCallKind, type CallKind } from "../sim/calls";
import { CallBubble } from "../ui/CallBubble";
import { ChatBubble } from "../ui/ChatBubble";
import { cleanChat } from "../sim/chat";
import { parseAdminCommand } from "../sim/admin";
import { applyAdminCommand } from "../admin";
import { useHud } from "../store";

export const WORLD_CHANNEL = "eog:world-1";
const NET_TICK = 1 / 5; // keep players² × tick under the project message budget
export const playerId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());

type RosterEntry = { id: string; sp: string };

export function Multiplayer() {
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const rosterIds = useRef(new Set<string>());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const acc = useRef(0);
  const last = useRef({ x: 0, z: 0, ry: 0, m: -1, at: -10 });

  useEffect(() => {
    const r = rt();
    const name = r.username;
    const chatTimes = new Map<string, number[]>();
    const channel = supabase.channel(WORLD_CHANNEL, {
      config: { broadcast: { self: false }, presence: { key: playerId } },
    });
    channel
      .on("broadcast", { event: "state" }, ({ payload }) => {
        const s = payload as RemoteState;
        if (s.id === playerId || !rosterIds.current.has(s.id)) return;
        const prev = r.remotes.get(s.id);
        r.remotes.set(s.id, s);
        if (!prev || prev.sp !== s.sp) {
          setRoster((list) => {
            const others = list.filter((e) => e.id !== s.id);
            return [...others, { id: s.id, sp: s.sp }];
          });
        }
      })
      .on("broadcast", { event: "hit" }, ({ payload }) => {
        const h = payload as { from: string; name: string; target: string; dmg: number };
        if (h.target !== playerId) return;
        const rr = rt();
        if (!rr.player.alive || rr.godMode) return;
        rr.vitals = damage(rr.vitals, h.dmg);
        rr.hurt = 1;
        rr.player.sleeping = false;
        useHud.getState().push(`${h.name} te atacou!`);
      })
      .on("broadcast", { event: "call" }, ({ payload }) => {
        const c = payload as { from: string; kind: unknown };
        if (!isCallKind(c.kind) || c.from === playerId) return;
        const s = r.remotes.get(c.from);
        const sp = s && DINO_BY_ID[s.sp];
        if (!s || !sp) return;
        const len = bodyLength(sp, s.g);
        const d = Math.hypot(s.x - r.player.x, s.z - r.player.z);
        r.remoteCalls.set(c.from, { kind: c.kind, at: performance.now() });
        audio.playCall(c.kind, sp, len, { x: s.x, y: s.y + len * 0.3, z: s.z }, d);
        reactToCall(r.bots, { kind: c.kind, x: s.x, z: s.z, len, speciesId: sp.id, diet: sp.diet });
        if (d < 120) useHud.getState().push(`${s.name} rugiu: ${CALL_NAMES[c.kind]}`);
      })
      .on("broadcast", { event: "chat" }, ({ payload }) => {
        const c = payload as { from: string; name?: unknown; text?: unknown };
        if (c.from === playerId || !rosterIds.current.has(c.from)) return;
        const text = cleanChat(c.text);
        if (!text) return;
        // drop spam from a sender that ignores the send limit
        const now = Date.now();
        const times = (chatTimes.get(c.from) ?? []).filter((t) => now - t < 10_000);
        if (times.length >= 6) return;
        chatTimes.set(c.from, [...times, now]);
        const who = r.remotes.get(c.from)?.name ?? cleanChat(c.name)?.slice(0, 20) ?? "Jogador";
        r.remoteChats.set(c.from, { text, at: performance.now() });
        useHud.getState().pushChat({ name: who, text, mine: false, admin: r.remotes.get(c.from)?.admin ?? false });
      })
      .on("presence", { event: "sync" }, () => {
        const ids = Object.keys(channel.presenceState());
        rosterIds.current = new Set(ids.filter((id) => id !== playerId));
        for (const id of [...r.remotes.keys()]) if (!rosterIds.current.has(id)) r.remotes.delete(id);
        setRoster((list) => list.filter((e) => rosterIds.current.has(e.id)));
        useHud.getState().set({ players: rosterIds.current.size + 1 });
      })
      .subscribe((status) => {
        console.log("[net] channel:", status);
        if (status === "SUBSCRIBED") channel.track({ name });
      });

    // Private, per-account doorbell. The row itself is read under RLS after each ring,
    // so a forged broadcast cannot grant admin powers or inject a payload.
    const seenCommands = new Set<string>();
    const commandsAfter = new Date(Date.now() - 2000).toISOString();
    let fetchingCommands = false;
    let commandFetchQueued = false;
    const fetchCommands = async () => {
      if (fetchingCommands) { commandFetchQueued = true; return; }
      fetchingCommands = true;
      const { data, error } = await supabase
        .from("admin_commands")
        .select("id, action, payload")
        .eq("target_user_id", r.userId)
        .gte("created_at", commandsAfter)
        .order("created_at", { ascending: true })
        .limit(50);
      if (!error) {
        for (const row of data ?? []) {
          if (seenCommands.has(row.id)) continue;
          seenCommands.add(row.id);
          const command = parseAdminCommand(row);
          if (command) applyAdminCommand(command);
        }
      }
      fetchingCommands = false;
      if (commandFetchQueued) { commandFetchQueued = false; void fetchCommands(); }
    };
    const adminChannel = supabase
      .channel(`eog:admin:${r.userId}`, { config: { private: true } })
      .on("broadcast", { event: "admin_command" }, () => { void fetchCommands(); })
      .subscribe((status) => { if (status === "SUBSCRIBED") void fetchCommands(); });

    channelRef.current = channel;
    r.sendHit = (target, dmg) => {
      channel.send({ type: "broadcast", event: "hit", payload: { from: playerId, name, target, dmg } });
    };
    r.sendCall = (kind) => {
      channel.send({ type: "broadcast", event: "call", payload: { from: playerId, kind } });
    };
    r.sendChat = (text) => {
      channel.send({ type: "broadcast", event: "chat", payload: { from: playerId, name, text } });
    };
    return () => {
      r.sendHit = null;
      r.sendCall = null;
      r.sendChat = null;
      channelRef.current = null;
      supabase.removeChannel(channel);
      supabase.removeChannel(adminChannel);
    };
  }, []);

  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05);
    acc.current += dt;
    if (acc.current < NET_TICK) return;
    acc.current = 0;
    const channel = channelRef.current;
    if (!channel || document.hidden) return;
    const r = rt();
    const p = r.player;
    const m = !p.alive ? 4 : p.flying ? 5 : p.sleeping ? 3 : p.speed > r.spec.speed * 1.2 ? 2 : p.speed > 0.3 ? 1 : 0;
    const x = Math.round(p.x * 100) / 100, z = Math.round(p.z * 100) / 100, ry = Math.round(p.heading * 100) / 100;
    const l = last.current;
    const moved = Math.abs(x - l.x) + Math.abs(z - l.z) + Math.abs(ry - l.ry) > 0.02 || m !== l.m;
    if (!moved && clock.elapsedTime - l.at < 1) return;
    last.current = { x, z, ry, m, at: clock.elapsedTime };
    const payload: RemoteState = {
      id: playerId, userId: r.userId, name: r.username, sp: r.spec.id, admin: r.isAdmin, g: Math.round(r.vitals.growth * 1000) / 1000,
      x, y: Math.round(p.y * 100) / 100, z, ry, m, hp: Math.round(r.vitals.health),
    };
    channel.send({ type: "broadcast", event: "state", payload });
  });

  return (
    <>
      {roster.map((e) => (
        <RemoteDino key={`${e.id}-${e.sp}`} id={e.id} sp={e.sp} />
      ))}
    </>
  );
}

function RemoteDino({ id, sp }: { id: string; sp: string }) {
  const spec = DINO_BY_ID[sp];
  const ref = useRef<THREE.Group>(null);
  const motion: Motion = useMemo(() => newMotion(1), []);
  const prev = useRef<{ x: number; z: number } | null>(null);
  const [label, setLabel] = useState("");
  const [call, setCall] = useState<{ kind: CallKind; at: number } | null>(null);
  const seenCall = useRef(0);
  const [chat, setChat] = useState<{ text: string; at: number } | null>(null);
  const seenChat = useRef(0);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = ref.current;
    const s = rt().remotes.get(id);
    if (!g || !s || !spec) return;
    g.visible = true;
    const t = 1 - Math.exp(-10 * dt);
    if (!prev.current || Math.hypot(g.position.x - s.x, g.position.z - s.z) > 20) g.position.set(s.x, s.y, s.z);
    else {
      g.position.x += (s.x - g.position.x) * t;
      g.position.y += (s.y - g.position.y) * t;
      g.position.z += (s.z - g.position.z) * t;
    }
    const dy = s.ry - g.rotation.y;
    g.rotation.y += Math.atan2(Math.sin(dy), Math.cos(dy)) * t;
    const pp = prev.current ?? { x: g.position.x, z: g.position.z };
    const v = Math.hypot(g.position.x - pp.x, g.position.z - pp.z) / Math.max(dt, 0.001);
    prev.current = { x: g.position.x, z: g.position.z };
    motion.length = bodyLength(spec, s.g);
    motion.speed += (v - motion.speed) * 0.2;
    motion.sleeping = s.m === 3;
    motion.dead = s.m === 4;
    motion.flying = s.m === 5;
    motion.roar = Math.max(0, motion.roar - dt / 1.3);
    const c = rt().remoteCalls.get(id);
    if (c && c.at !== seenCall.current) {
      seenCall.current = c.at;
      motion.roar = 1;
      setCall(c);
    }
    const ch = rt().remoteChats.get(id);
    if (ch && ch.at !== seenChat.current) {
      seenChat.current = ch.at;
      setChat(ch);
    }
    const want = `${s.admin ? "[ADM] " : ""}${s.name} · ${spec.name}`;
    if (want !== label) setLabel(want);
  });
  const isAdmin = rt().remotes.get(id)?.admin ?? false;
  if (!spec) return null;
  return (
    <group ref={ref} visible={false}>
      <DinoModel spec={spec} motion={motion} />
      <Html position={[0, 1 + spec.length * 0.45, 0]} center distanceFactor={20} zIndexRange={[10, 0]}>
        <div className="player-tag" data-admin={isAdmin}>{label}</div>
      </Html>
      {chat && <ChatBubble key={chat.at} text={chat.text} y={2.4 + spec.length * 0.45} admin={isAdmin} onDone={() => setChat(null)} />}
      {call && <CallBubble key={call.at} kind={call.kind} y={1.9 + spec.length * 0.45} onDone={() => setCall(null)} />}
    </group>
  );
}
