import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Coins, Leaf, Lock, LogOut, Play, Skull } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { profileQuery } from "@/lib/profile";
import { CARNIVORES, DINO_BY_ID, DINOS, HERBIVORES, type DinoSpec } from "@/game/data/dinos";
import { DinoPreview, type PreviewRoar } from "@/game/ui/DinoPreview";
import { VoicePreview } from "@/game/ui/VoicePreview";
import { stageName } from "@/game/sim/growth";

export const Route = createFileRoute("/_authenticated/menu")({
  head: () => ({
    meta: [
      { title: "Escolha seu dinossauro — Era Of Giants" },
      { name: "description", content: "Escolha, compre e entre no mundo aberto com herbívoros e carnívoros." },
      { property: "og:title", content: "Escolha seu dinossauro — Era Of Giants" },
      { property: "og:description", content: "Escolha, compre e entre no mundo aberto com herbívoros e carnívoros." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery),
  component: MenuPage,
});

const MAX = {
  length: Math.max(...DINOS.map((d) => d.length)),
  hp: Math.max(...DINOS.map((d) => d.hp)),
  sprint: Math.max(...DINOS.map((d) => d.sprint)),
  bite: Math.max(...DINOS.map((d) => d.bite)),
  swim: Math.max(...DINOS.map((d) => d.swim)),
};

function Stat({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="dino-stat">
      <span>{label}</span>
      <div className="dino-stat-track"><div className="dino-stat-fill" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>
    </div>
  );
}

function MenuPage() {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"herbivore" | "carnivore">("herbivore");
  const [selectedId, setSelectedId] = useState("psittacosaurus");
  const [roar, setRoar] = useState<PreviewRoar>(null);
  const selected = DINO_BY_ID[selectedId] ?? HERBIVORES[0]!;
  const list = tab === "herbivore" ? HERBIVORES : CARNIVORES;
  const owned = profile.owned_dinos.includes(selected.id);
  const growth = profile.growth[selected.id] ?? 0;

  const buy = useMutation({
    mutationFn: async (spec: DinoSpec) => {
      const { error } = await supabase.rpc("buy_dino", { p_dino: spec.id });
      if (error) throw error;
    },
    onSuccess: (_, spec) => {
      toast.success(`${spec.name} agora é seu!`);
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (e: Error) => toast.error(/coins/.test(e.message) ? "Moedas insuficientes." : e.message),
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <main className="menu-page">
      <header className="menu-header">
        <h1 className="font-display menu-logo">Era Of Giants</h1>
        <div className="menu-header-right">
          <span className="hud-chip"><Coins className="size-4" /> {profile.coins}</span>
          {profile.isAdmin && <span className="admin-tag">ADM</span>}
          <span className="menu-user">{profile.username}</span>
          <button className="hud-chip hud-chip--button" onClick={signOut} aria-label="Sair"><LogOut className="size-4" /></button>
        </div>
      </header>

      <section className="menu-body">
        <div className="menu-preview">
          <div className="preview-canvas"><DinoPreview spec={selected} roar={roar} /></div>
          <div className="preview-info">
            <div className="flex items-center gap-2">
              <span className="diet-badge" data-diet={selected.diet}>
                {selected.diet === "herbivore" ? <Leaf className="size-3" /> : <Skull className="size-3" />}
                {selected.diet === "herbivore" ? "Herbívoro" : "Carnívoro"}
              </span>
              {owned && <span className="diet-badge">{stageName(growth)} · {Math.round(growth * 100)}%</span>}
            </div>
            <h2 className="font-display preview-name">{selected.name}</h2>
            <p className="preview-blurb">{selected.blurb}</p>
            <div className="dino-stats">
              <Stat label="Tamanho" value={selected.length} max={MAX.length} />
              <Stat label="Vida" value={selected.hp} max={MAX.hp} />
              <Stat label="Velocidade" value={selected.sprint} max={MAX.sprint} />
              <Stat label="Ataque" value={selected.bite} max={MAX.bite} />
              <Stat label="Natação" value={selected.swim} max={MAX.swim} />
            </div>
            <VoicePreview key={selected.id} spec={selected} onCall={(dur) => setRoar({ id: Date.now(), dur })} />
            {owned ? (
              <button className="menu-cta" onClick={() => navigate({ to: "/play", search: { dino: selected.id } })}>
                <Play className="size-5" /> Jogar
              </button>
            ) : (
              <button className="menu-cta" disabled={buy.isPending || profile.coins < selected.price} onClick={() => buy.mutate(selected)}>
                <Coins className="size-5" /> Comprar por {selected.price}
              </button>
            )}
            {!owned && profile.coins < selected.price && <p className="auth-note">Ganhe 20 moedas por minuto sobrevivendo.</p>}
          </div>
        </div>

        <div className="menu-roster">
          <div className="auth-tabs">
            <button className="auth-tab" data-active={tab === "herbivore"} onClick={() => setTab("herbivore")}><Leaf className="size-4" /> Herbívoros</button>
            <button className="auth-tab" data-active={tab === "carnivore"} onClick={() => setTab("carnivore")}><Skull className="size-4" /> Carnívoros</button>
          </div>
          <div className="dino-grid">
            {list.map((d) => {
              const has = profile.owned_dinos.includes(d.id);
              return (
                <button key={d.id} className="dino-card" data-selected={d.id === selected.id} data-diet={d.diet} onClick={() => setSelectedId(d.id)}>
                  <span className="dino-swatch" style={{ background: `linear-gradient(135deg, ${d.colors.body}, ${d.colors.accent})` }} />
                  <span className="dino-card-name">{d.name}</span>
                  <span className="dino-card-price">
                    {has ? "Seu" : d.price === 0 ? "Grátis" : <><Lock className="size-3" /> {d.price}</>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
