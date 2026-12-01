import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { DINO_BY_ID } from "@/game/data/dinos";
import { Game } from "@/game/Game";
import { profileQuery } from "@/lib/profile";

export const Route = createFileRoute("/_authenticated/play")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({ dino: typeof s["dino"] === "string" ? s["dino"] : "psittacosaurus" }),
  head: () => ({
    meta: [
      { title: "No mundo — Era Of Giants" },
      { name: "description", content: "Sobreviva, cresça e domine o mundo aberto de Era Of Giants." },
      { property: "og:title", content: "No mundo — Era Of Giants" },
      { property: "og:description", content: "Sobreviva, cresça e domine o mundo aberto de Era Of Giants." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery),
  component: PlayPage,
});

function PlayPage() {
  const { dino } = Route.useSearch();
  const { data: profile } = useSuspenseQuery(profileQuery);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const spec = DINO_BY_ID[dino];
  const owned = !!spec && profile.owned_dinos.includes(spec.id);

  useEffect(() => {
    if (!owned) navigate({ to: "/menu", replace: true });
  }, [owned, navigate]);

  const exit = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["profile"] });
    navigate({ to: "/menu" });
  }, [qc, navigate]);
  const onCoins = useCallback(() => {}, []);
  const onDeath = useCallback(() => { qc.invalidateQueries({ queryKey: ["profile"] }); }, [qc]);

  if (!spec || !owned) return null;
  return (
    <Game
      spec={spec}
      userId={profile.id}
      username={profile.username}
      isAdmin={profile.isAdmin}
      growth={profile.growth[spec.id] ?? 0}
      coins={profile.coins}
      onExit={exit}
      onCoins={onCoins}
      onDeath={onDeath}
    />
  );
}
